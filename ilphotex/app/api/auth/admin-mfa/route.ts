import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  hashSessionToken,
} from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import {
  ADMIN_MFA_CHALLENGE_COOKIE,
  ADMIN_MFA_MAX_ATTEMPTS,
  createTotpSecret,
  createTotpUri,
  decryptMfaSecret as decryptTotpSecret,
  encryptMfaSecret as encryptTotpSecret,
  getMfaEncryptionKey,
  verifyTotpCode,
} from "@/lib/admin-mfa";
import { getPrisma } from "@/lib/prisma";

const noStore = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: noStore });
}

function clearChallengeCookie(response: NextResponse) {
  response.cookies.set(ADMIN_MFA_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

async function findChallenge(request: NextRequest) {
  const token = request.cookies.get(ADMIN_MFA_CHALLENGE_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) return null;
  const prisma = getPrisma();
  const challenge = await prisma.adminMfaChallenge.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      admin: {
        select: {
          id: true,
          email: true,
          name: true,
          mfaSecretEncrypted: true,
          mfaLastTotpStep: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      },
    },
  });
  if (
    !challenge ||
    challenge.expiresAt <= new Date() ||
    challenge.attempts >= ADMIN_MFA_MAX_ATTEMPTS ||
    (challenge.mode !== "ENROLL" && challenge.mode !== "VERIFY")
  ) {
    return null;
  }
  return challenge;
}

async function isMfaPolicyEnabled() {
  const setting = await getPrisma().systemSetting.findUnique({
    where: { key: "admin_mfa_enabled" },
    select: { value: true },
  });
  return setting?.value === "true";
}

export async function GET(request: NextRequest) {
  const challenge = await findChallenge(request);
  if (!challenge) {
    const response = jsonError("Your sign-in verification expired. Sign in again.", 401);
    clearChallengeCookie(response);
    return response;
  }
  if (!(await isMfaPolicyEnabled())) {
    const response = jsonError("Administrator MFA is currently disabled.", 409);
    clearChallengeCookie(response);
    return response;
  }
  if (!getMfaEncryptionKey()) {
    return jsonError("Administrator MFA encryption is not configured.", 503);
  }

  if (challenge.mode === "VERIFY") {
    return NextResponse.json(
      { mode: "verify" },
      { headers: noStore },
    );
  }

  let pendingSecret = challenge.pendingSecret;
  if (!pendingSecret) {
    pendingSecret = encryptTotpSecret(createTotpSecret());
    await getPrisma().adminMfaChallenge.updateMany({
      where: {
        id: challenge.id,
        pendingSecret: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: ADMIN_MFA_MAX_ATTEMPTS },
      },
      data: { pendingSecret },
    });
    const refreshed = await getPrisma().adminMfaChallenge.findUnique({
      where: { id: challenge.id },
      select: { pendingSecret: true },
    });
    pendingSecret = refreshed?.pendingSecret ?? null;
  }
  if (!pendingSecret) {
    return jsonError("Unable to start authenticator enrollment. Sign in again.", 500);
  }

  let secret: string;
  try {
    secret = decryptTotpSecret(pendingSecret);
  } catch {
    return jsonError(
      "Unable to decrypt the enrollment key. Restore the configured MFA encryption key.",
      503,
    );
  }
  return NextResponse.json(
    {
      mode: "enroll",
      secret,
      otpauthUrl: createTotpUri(challenge.admin.email, secret),
    },
    { headers: noStore },
  );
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
  if (!(await isMfaPolicyEnabled())) {
    const response = jsonError("Administrator MFA is currently disabled.", 409);
    clearChallengeCookie(response);
    return response;
  }
  if (!getMfaEncryptionKey()) {
    return jsonError("Administrator MFA encryption is not configured.", 503);
  }

  const encryptedSecret =
    challenge.mode === "ENROLL"
      ? challenge.pendingSecret
      : challenge.admin.mfaSecretEncrypted;
  if (!encryptedSecret) {
    return jsonError("Authenticator setup is incomplete. Sign in again.", 409);
  }
  let secret: string;
  try {
    secret = decryptTotpSecret(encryptedSecret);
  } catch {
    return jsonError(
      "Unable to decrypt the authenticator key. Restore the configured MFA encryption key.",
      503,
    );
  }
  const acceptedStep = verifyTotpCode(
    secret,
    code,
    challenge.admin.mfaLastTotpStep,
  );
  const prisma = getPrisma();
  if (acceptedStep === null) {
    const update = await prisma.adminMfaChallenge.updateMany({
      where: {
        id: challenge.id,
        attempts: { lt: ADMIN_MFA_MAX_ATTEMPTS },
        expiresAt: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    if (update.count > 0) {
      const isSuperAdmin =
        challenge.admin.roles.some(({ role }) => role.name === "SUPER_ADMIN") ||
        challenge.admin.email.toLowerCase() ===
          process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
      await prisma.adminAuditEvent.create({
        data: {
          adminId: challenge.adminId,
          actorName: challenge.admin.name,
          action: "ADMIN_MFA_LOGIN_FAILED",
          resourceType: "AdminUser",
          resourceId: challenge.adminId,
          details: {
            actorRole: isSuperAdmin ? "Super Admin" : "Admin",
            mfaMode: challenge.mode,
            reason: "INVALID_OR_REUSED_CODE",
          },
          ...getAuditRequestMetadata(request),
        },
      });
    }
    if (update.count === 0 || challenge.attempts + 1 >= ADMIN_MFA_MAX_ATTEMPTS) {
      await prisma.adminMfaChallenge.deleteMany({
        where: { id: challenge.id },
      });
      const response = jsonError(
        "Too many incorrect codes. Sign in again to retry.",
        429,
      );
      clearChallengeCookie(response);
      return response;
    }
    return jsonError("That authenticator code is incorrect. Try the current code.", 401);
  }

  const sessionToken = createSessionToken();
  const sessionExpiresAt = new Date(
    Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000,
  );
  const challengeToken = request.cookies.get(ADMIN_MFA_CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    return jsonError("Your sign-in verification expired. Sign in again.", 401);
  }
  const result = await prisma.$transaction(async (transaction) => {
    const setting = await transaction.systemSetting.findUnique({
      where: { key: "admin_mfa_enabled" },
      select: { value: true },
    });
    if (setting?.value !== "true") return "DISABLED" as const;

    const consumed = await transaction.adminMfaChallenge.deleteMany({
      where: {
        id: challenge.id,
        tokenHash: hashSessionToken(challengeToken),
        expiresAt: { gt: new Date() },
        attempts: { lt: ADMIN_MFA_MAX_ATTEMPTS },
      },
    });
    if (consumed.count !== 1) return "EXPIRED" as const;

    const update = await transaction.adminUser.updateMany({
      where: {
        id: challenge.adminId,
        OR: [
          { mfaLastTotpStep: null },
          { mfaLastTotpStep: { lt: BigInt(acceptedStep) } },
        ],
      },
      data: {
        mfaLastTotpStep: BigInt(acceptedStep),
        ...(challenge.mode === "ENROLL"
          ? {
              mfaSecretEncrypted: encryptedSecret,
              mfaEnrolledAt: new Date(),
            }
          : {}),
      },
    });
    if (update.count !== 1) return "REPLAY" as const;

    await transaction.adminSession.create({
      data: {
        adminId: challenge.adminId,
        tokenHash: hashSessionToken(sessionToken),
        mfaVerifiedAt: new Date(),
        expiresAt: sessionExpiresAt,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: challenge.adminId,
        actorName: challenge.admin.name,
        action:
          challenge.mode === "ENROLL"
            ? "ADMIN_MFA_ENROLLED"
            : "ADMIN_LOGIN_MFA_VERIFIED",
        resourceType: "AdminUser",
        resourceId: challenge.adminId,
        details: {
          actorRole:
            challenge.admin.roles.some(({ role }) => role.name === "SUPER_ADMIN") ||
            challenge.admin.email.toLowerCase() ===
              process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase()
              ? "Super Admin"
              : "Admin",
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return "SUCCESS" as const;
  });

  if (result !== "SUCCESS") {
    const response = jsonError(
      result === "DISABLED"
        ? "Administrator MFA is currently disabled. Sign in again."
        : result === "REPLAY"
          ? "That authenticator code has already been used. Sign in again."
          : "Your sign-in verification expired. Sign in again.",
      result === "DISABLED" ? 409 : 401,
    );
    clearChallengeCookie(response);
    return response;
  }

  const response = NextResponse.json(
    { success: true, redirectTo: "/admin" },
    { headers: noStore },
  );
  response.cookies.set(ADMIN_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: sessionExpiresAt,
  });
  clearChallengeCookie(response);
  return response;
}
