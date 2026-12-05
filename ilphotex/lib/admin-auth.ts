import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getPrisma } from "@/lib/prisma";

export const ADMIN_SESSION_COOKIE = "ils_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8;

type AdminSessionUser = { id: string; email: string; name: string };

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSessionToken(): string {
  return randomBytes(32).toString("hex");
}

export async function getAdminSession(): Promise<AdminSessionUser | null> {
  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const prisma = getPrisma();
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash },
    select: {
      admin: {
        select: {
          id: true,
          email: true,
          name: true,
          mfaSecretEncrypted: true,
        },
      },
      mfaVerifiedAt: true,
      expiresAt: true,
    },
  });

  if (!session) {
    return null;
  }
  if (session.expiresAt <= new Date()) {
    await prisma.adminSession.deleteMany({ where: { tokenHash } });
    return null;
  }

  const mfaPolicy = await prisma.systemSetting.findUnique({
    where: { key: "admin_mfa_enabled" },
    select: { value: true },
  });
  if (
    mfaPolicy?.value === "true" &&
    (!session.mfaVerifiedAt || !session.admin.mfaSecretEncrypted)
  ) {
    await prisma.adminSession.deleteMany({ where: { tokenHash } });
    return null;
  }

  return session.admin;
}
