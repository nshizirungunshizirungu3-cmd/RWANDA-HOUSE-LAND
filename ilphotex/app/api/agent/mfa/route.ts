import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  hashSessionToken,
} from "@/lib/admin-auth";
import {
  AGENT_MFA_ENROLLMENT_COOKIE,
  AGENT_MFA_MAX_ATTEMPTS,
  AGENT_MFA_CHALLENGE_TTL_SECONDS,
  createTotpSecret,
  createTotpUri,
  decryptAgentMfaSecret,
  encryptAgentMfaSecret,
  getAgentMfaEncryptionKey,
  verifyTotpCode,
} from "@/lib/agent-mfa";
import { AGENT_SESSION_COOKIE, getPublicAccountSession } from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { verifyPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";

const noStore = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: noStore });
}

function clearEnrollmentCookie(response: NextResponse) {
  response.cookies.set(AGENT_MFA_ENROLLMENT_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

async function getAgentContext(request: NextRequest) {
  const account = await getPublicAccountSession();
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value;
  if (
    !account ||
    account.type !== "agent" ||
    account.status !== "APPROVED" ||
    !token ||
    !/^[\da-f]{64}$/i.test(token)
  ) {
    return null;
  }
  const tokenHash = hashSessionToken(token);
  const session = await getPrisma().agentSession.findFirst({
    where: {
      tokenHash,
      agentId: account.id,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  return session ? { account, tokenHash } : null;
}

async function findEnrollmentChallenge(request: NextRequest, agentId: string) {
  const token = request.cookies.get(AGENT_MFA_ENROLLMENT_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) return null;
  const challenge = await getPrisma().agentMfaChallenge.findUnique({
    where: { tokenHash: hashSessionToken(token) },
  });
  if (
    !challenge ||
    challenge.agentId !== agentId ||
    challenge.mode !== "ENROLL" ||
    challenge.expiresAt <= new Date() ||
    challenge.attempts >= AGENT_MFA_MAX_ATTEMPTS ||
    !challenge.pendingSecret
  ) {
    return null;
  }
  return challenge;
}

async function readBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const context = await getAgentContext(request);
  if (!context) return jsonError("Sign in with an approved Agent account.", 401);
  const agent = await getPrisma().agent.findUnique({
    where: { id: context.account.id },
    select: { mfaSecretEncrypted: true },
  });
  return NextResponse.json(
    {
      enabled: Boolean(agent?.mfaSecretEncrypted),
      encryptionReady: Boolean(getAgentMfaEncryptionKey()),
    },
    { headers: noStore },
  );
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return jsonError("This security update is not allowed.", 403);
  }
  const context = await getAgentContext(request);
  if (!context) return jsonError("Sign in with an approved Agent account.", 401);
  const body = await readBody(request);
  if (!body || typeof body.action !== "string") {
    return jsonError("Choose a valid two-factor action.", 400);
  }

  const prisma = getPrisma();
  if (body.action === "start-enrollment") {
    const currentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    if (!currentPassword || currentPassword.length > 1024) {
      return jsonError("Enter your current password to set up two-factor authentication.", 400);
    }
    if (!getAgentMfaEncryptionKey()) {
      return jsonError("Agent MFA encryption is not configured.", 503);
    }
    const agent = await prisma.agent.findUnique({
      where: { id: context.account.id },
      select: { email: true, passwordHash: true, mfaSecretEncrypted: true },
    });
    if (
      !agent?.passwordHash ||
      !(await verifyPassword(currentPassword, agent.passwordHash))
    ) {
      return jsonError("Current password is incorrect.", 403);
    }
    if (agent.mfaSecretEncrypted) {
      return jsonError("Two-factor authentication is already enabled.", 409);
    }

    const secret = createTotpSecret();
    const pendingSecret = encryptAgentMfaSecret(secret);
    const challengeToken = createSessionToken();
    const expiresAt = new Date(
      Date.now() + AGENT_MFA_CHALLENGE_TTL_SECONDS * 1000,
    );
    await prisma.$transaction([
      prisma.agentMfaChallenge.deleteMany({
        where: { agentId: context.account.id, mode: "ENROLL" },
      }),
      prisma.agentMfaChallenge.create({
        data: {
          tokenHash: hashSessionToken(challengeToken),
          agentId: context.account.id,
          mode: "ENROLL",
          pendingSecret,
          expiresAt,
        },
      }),
      prisma.adminAuditEvent.create({
        data: {
          actorName: context.account.name,
          action: "AGENT_MFA_ENROLLMENT_STARTED",
          resourceType: "Agent",
          resourceId: context.account.id,
          details: { actorRole: "Agent" },
          ...getAuditRequestMetadata(request),
        },
      }),
    ]);

    const response = NextResponse.json(
      {
        mode: "enroll",
        secret,
        otpauthUrl: createTotpUri(agent.email ?? context.account.id, secret),
      },
      { headers: noStore },
    );
    response.cookies.set(AGENT_MFA_ENROLLMENT_COOKIE, challengeToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: expiresAt,
    });
    return response;
  }

  if (body.action === "verify-enrollment") {
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      return jsonError("Enter the six-digit authenticator code.", 400);
    }
    const challenge = await findEnrollmentChallenge(request, context.account.id);
    if (!challenge || !challenge.pendingSecret) {
      const response = jsonError("Authenticator setup expired. Start again.", 401);
      clearEnrollmentCookie(response);
      return response;
    }
    const agent = await prisma.agent.findUnique({
      where: { id: context.account.id },
      select: { mfaLastTotpStep: true, mfaSecretEncrypted: true },
    });
    if (!agent || agent.mfaSecretEncrypted) {
      const response = jsonError("Authenticator setup is no longer available.", 409);
      clearEnrollmentCookie(response);
      return response;
    }
    let secret: string;
    try {
      secret = decryptAgentMfaSecret(challenge.pendingSecret);
    } catch {
      return jsonError(
        "Unable to decrypt the enrollment key. Restore the configured Agent MFA key.",
        503,
      );
    }
    const acceptedStep = verifyTotpCode(secret, code, agent.mfaLastTotpStep);
    if (acceptedStep === null) {
      const updated = await prisma.agentMfaChallenge.updateMany({
        where: {
          id: challenge.id,
          attempts: { lt: AGENT_MFA_MAX_ATTEMPTS },
          expiresAt: { gt: new Date() },
        },
        data: { attempts: { increment: 1 } },
      });
      if (updated.count > 0) {
        await prisma.adminAuditEvent.create({
          data: {
            actorName: context.account.name,
            action: "AGENT_MFA_ENROLLMENT_FAILED",
            resourceType: "Agent",
            resourceId: context.account.id,
            details: { actorRole: "Agent", reason: "INVALID_OR_REUSED_CODE" },
            ...getAuditRequestMetadata(request),
          },
        });
      }
      if (updated.count === 0 || challenge.attempts + 1 >= AGENT_MFA_MAX_ATTEMPTS) {
        await prisma.agentMfaChallenge.deleteMany({ where: { id: challenge.id } });
        const response = jsonError(
          "Too many incorrect codes. Start enrollment again.",
          429,
        );
        clearEnrollmentCookie(response);
        return response;
      }
      return jsonError("That authenticator code is incorrect. Try the current code.", 401);
    }

    const rawChallengeToken =
      request.cookies.get(AGENT_MFA_ENROLLMENT_COOKIE)?.value ?? "";
    const now = new Date();
    const enrolled = await prisma.$transaction(async (transaction) => {
      const consumed = await transaction.agentMfaChallenge.deleteMany({
        where: {
          id: challenge.id,
          tokenHash: hashSessionToken(rawChallengeToken),
          mode: "ENROLL",
          expiresAt: { gt: now },
          attempts: { lt: AGENT_MFA_MAX_ATTEMPTS },
        },
      });
      if (consumed.count !== 1) return false;
      const updated = await transaction.agent.updateMany({
        where: {
          id: context.account.id,
          mfaSecretEncrypted: null,
          OR: [
            { mfaLastTotpStep: null },
            { mfaLastTotpStep: { lt: BigInt(acceptedStep) } },
          ],
        },
        data: {
          mfaSecretEncrypted: challenge.pendingSecret,
          mfaEnrolledAt: now,
          mfaLastTotpStep: BigInt(acceptedStep),
        },
      });
      if (updated.count !== 1) return false;
      await transaction.agentSession.deleteMany({
        where: {
          agentId: context.account.id,
          tokenHash: { not: context.tokenHash },
        },
      });
      await transaction.agentMfaChallenge.deleteMany({
        where: {
          agentId: context.account.id,
          id: { not: challenge.id },
        },
      });
      await transaction.agentSession.updateMany({
        where: { agentId: context.account.id, tokenHash: context.tokenHash },
        data: { mfaVerifiedAt: now },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: context.account.name,
          action: "AGENT_MFA_ENROLLED",
          resourceType: "Agent",
          resourceId: context.account.id,
          details: { actorRole: "Agent", otherSessionsRevoked: true },
          ...getAuditRequestMetadata(request),
        },
      });
      return true;
    });
    if (!enrolled) {
      const response = jsonError("Authenticator setup expired. Start again.", 409);
      clearEnrollmentCookie(response);
      return response;
    }
    const response = NextResponse.json({ success: true, enabled: true }, { headers: noStore });
    clearEnrollmentCookie(response);
    return response;
  }

  if (body.action === "disable") {
    const currentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!currentPassword || currentPassword.length > 1024 || !/^\d{6}$/.test(code)) {
      return jsonError("Enter your current password and authenticator code.", 400);
    }
    if (!getAgentMfaEncryptionKey()) {
      return jsonError("Agent MFA encryption is not configured.", 503);
    }
    const agent = await prisma.agent.findUnique({
      where: { id: context.account.id },
      select: {
        passwordHash: true,
        mfaSecretEncrypted: true,
        mfaLastTotpStep: true,
      },
    });
    if (
      !agent?.passwordHash ||
      !(await verifyPassword(currentPassword, agent.passwordHash))
    ) {
      return jsonError("Current password is incorrect.", 403);
    }
    if (!agent.mfaSecretEncrypted) {
      return jsonError("Two-factor authentication is not enabled.", 409);
    }
    let secret: string;
    try {
      secret = decryptAgentMfaSecret(agent.mfaSecretEncrypted);
    } catch {
      return jsonError(
        "Unable to decrypt the authenticator key. Restore the configured Agent MFA key.",
        503,
      );
    }
    const acceptedStep = verifyTotpCode(secret, code, agent.mfaLastTotpStep);
    if (acceptedStep === null) {
      await prisma.adminAuditEvent.create({
        data: {
          actorName: context.account.name,
          action: "AGENT_MFA_DISABLE_FAILED",
          resourceType: "Agent",
          resourceId: context.account.id,
          details: { actorRole: "Agent", reason: "INVALID_OR_REUSED_CODE" },
          ...getAuditRequestMetadata(request),
        },
      });
      return jsonError("That authenticator code is incorrect.", 401);
    }

    const changed = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.agent.updateMany({
        where: {
          id: context.account.id,
          passwordHash: agent.passwordHash,
          mfaSecretEncrypted: agent.mfaSecretEncrypted,
          OR: [
            { mfaLastTotpStep: null },
            { mfaLastTotpStep: { lt: BigInt(acceptedStep) } },
          ],
        },
        data: {
          mfaSecretEncrypted: null,
          mfaEnrolledAt: null,
          mfaLastTotpStep: BigInt(acceptedStep),
        },
      });
      if (updated.count !== 1) return false;
      await transaction.agentSession.deleteMany({
        where: {
          agentId: context.account.id,
          tokenHash: { not: context.tokenHash },
        },
      });
      await transaction.agentSession.updateMany({
        where: { agentId: context.account.id, tokenHash: context.tokenHash },
        data: { mfaVerifiedAt: null },
      });
      await transaction.agentMfaChallenge.deleteMany({
        where: { agentId: context.account.id },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: context.account.name,
          action: "AGENT_MFA_DISABLED",
          resourceType: "Agent",
          resourceId: context.account.id,
          details: { actorRole: "Agent", otherSessionsRevoked: true },
          ...getAuditRequestMetadata(request),
        },
      });
      return true;
    });
    if (!changed) {
      return jsonError("Security settings changed elsewhere. Refresh and retry.", 409);
    }
    return NextResponse.json(
      { success: true, enabled: false },
      { headers: noStore },
    );
  }

  return jsonError("Choose a valid two-factor action.", 400);
}
