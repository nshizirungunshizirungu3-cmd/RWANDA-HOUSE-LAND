import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  hashSessionToken,
} from "@/lib/admin-auth";
import {
  AGENT_MFA_CHALLENGE_COOKIE,
  AGENT_MFA_MAX_ATTEMPTS,
  decryptAgentMfaSecret,
  getAgentMfaEncryptionKey,
  verifyTotpCode,
} from "@/lib/agent-mfa";
import { AGENT_SESSION_COOKIE } from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const noStore = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: noStore });
}

function clearChallengeCookie(response: NextResponse) {
  response.cookies.set(AGENT_MFA_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

async function findChallenge(request: NextRequest) {
  const token = request.cookies.get(AGENT_MFA_CHALLENGE_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) return null;
  const challenge = await getPrisma().agentMfaChallenge.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      agent: {
        select: {
          id: true,
          name: true,
          status: true,
          mfaSecretEncrypted: true,
          mfaLastTotpStep: true,
        },
      },
    },
  });
  if (
    !challenge ||
    challenge.mode !== "LOGIN_VERIFY" ||
    challenge.expiresAt <= new Date() ||
    challenge.attempts >= AGENT_MFA_MAX_ATTEMPTS ||
    challenge.agent.status === "SUSPENDED" ||
    !challenge.agent.mfaSecretEncrypted
  ) {
    return null;
  }
  return challenge;
}

export async function GET(request: NextRequest) {
  const challenge = await findChallenge(request);
  if (!challenge) {
    const response = jsonError("Your sign-in verification expired. Sign in again.", 401);
    clearChallengeCookie(response);
    return response;
  }
  if (!getAgentMfaEncryptionKey()) {
    return jsonError("Agent MFA encryption is not configured.", 503);
  }
  try {
    decryptAgentMfaSecret(challenge.agent.mfaSecretEncrypted!);
  } catch {
    return jsonError(
      "Unable to decrypt the Agent authenticator key. Contact ILS support.",
      503,
    );
  }
  return NextResponse.json({ mode: "verify" }, { headers: noStore });
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return jsonError("This verification request is not allowed.", 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter the six-digit authenticator code.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    typeof (body as Record<string, unknown>).code !== "string"
  ) {
    return jsonError("Enter the six-digit authenticator code.", 400);
  }
  const code = ((body as Record<string, string>).code ?? "").trim();
  if (!/^\d{6}$/.test(code)) {
    return jsonError("Enter the six-digit authenticator code.", 400);
  }

  const challenge = await findChallenge(request);
  if (!challenge) {
    const response = jsonError("Your sign-in verification expired. Sign in again.", 401);
    clearChallengeCookie(response);
    return response;
  }
  if (!getAgentMfaEncryptionKey()) {
    return jsonError("Agent MFA encryption is not configured.", 503);
  }
  let secret: string;
  try {
    secret = decryptAgentMfaSecret(challenge.agent.mfaSecretEncrypted!);
  } catch {
    return jsonError(
      "Unable to decrypt the Agent authenticator key. Contact ILS support.",
      503,
    );
  }

  const acceptedStep = verifyTotpCode(
    secret,
    code,
    challenge.agent.mfaLastTotpStep,
  );
  const prisma = getPrisma();
  if (acceptedStep === null) {
    const update = await prisma.agentMfaChallenge.updateMany({
      where: {
        id: challenge.id,
        attempts: { lt: AGENT_MFA_MAX_ATTEMPTS },
        expiresAt: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    if (update.count > 0) {
      await prisma.adminAuditEvent.create({
        data: {
          actorName: challenge.agent.name,
          action: "AGENT_MFA_LOGIN_FAILED",
          resourceType: "Agent",
          resourceId: challenge.agentId,
          details: { actorRole: "Agent", reason: "INVALID_OR_REUSED_CODE" },
          ...getAuditRequestMetadata(request),
        },
      });
    }
    if (update.count === 0 || challenge.attempts + 1 >= AGENT_MFA_MAX_ATTEMPTS) {
      await prisma.agentMfaChallenge.deleteMany({ where: { id: challenge.id } });
      const response = jsonError(
        "Too many incorrect codes. Sign in again to retry.",
        429,
      );
      clearChallengeCookie(response);
      return response;
    }
    return jsonError("That authenticator code is incorrect. Try the current code.", 401);
  }

  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000);
  const challengeToken = request.cookies.get(AGENT_MFA_CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    return jsonError("Your sign-in verification expired. Sign in again.", 401);
  }
  const result = await prisma.$transaction(async (transaction) => {
    const consumed = await transaction.agentMfaChallenge.deleteMany({
      where: {
        id: challenge.id,
        tokenHash: hashSessionToken(challengeToken),
        mode: "LOGIN_VERIFY",
        expiresAt: { gt: new Date() },
        attempts: { lt: AGENT_MFA_MAX_ATTEMPTS },
      },
    });
    if (consumed.count !== 1) return "EXPIRED" as const;

    const updated = await transaction.agent.updateMany({
      where: {
        id: challenge.agentId,
        status: { not: "SUSPENDED" },
        mfaSecretEncrypted: challenge.agent.mfaSecretEncrypted,
        OR: [
          { mfaLastTotpStep: null },
          { mfaLastTotpStep: { lt: BigInt(acceptedStep) } },
        ],
      },
      data: { mfaLastTotpStep: BigInt(acceptedStep) },
    });
    if (updated.count !== 1) return "REPLAY" as const;

    await transaction.agentSession.create({
      data: {
        agentId: challenge.agentId,
        tokenHash,
        mfaVerifiedAt: new Date(),
        expiresAt,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: challenge.agent.name,
        action: "AGENT_LOGIN_MFA_VERIFIED",
        resourceType: "Agent",
        resourceId: challenge.agentId,
        details: { actorRole: "Agent" },
        ...getAuditRequestMetadata(request),
      },
    });
    return "SUCCESS" as const;
  });
  if (result !== "SUCCESS") {
    const response = jsonError(
      result === "REPLAY"
        ? "That authenticator code has already been used. Sign in again."
        : "Your sign-in verification expired. Sign in again.",
      401,
    );
    clearChallengeCookie(response);
    return response;
  }

  const response = NextResponse.json(
    { success: true, redirectTo: "/agent" },
    { headers: noStore },
  );
  response.cookies.set(AGENT_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
  clearChallengeCookie(response);
  return response;
}
