import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  hashPasswordResetToken,
  isValidResetPassword,
} from "@/lib/password-reset";
import { getPrisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { NextRequest, NextResponse } from "next/server";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return jsonError("This password reset is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a new password.", 400);
  }
  if (
    !isRecord(body) ||
    typeof body.resetToken !== "string" ||
    !/^[\da-f]{64}$/i.test(body.resetToken) ||
    typeof body.password !== "string"
  ) {
    return jsonError("Enter a valid reset request and new password.", 400);
  }

  const resetToken = body.resetToken;
  const password = body.password;
  const prisma = getPrisma();
  const challenge = await prisma.passwordResetChallenge.findUnique({
    where: { resetTokenHash: hashPasswordResetToken(resetToken) },
  });
  const now = new Date();
  if (
    !challenge ||
    !challenge.accountType ||
    !challenge.accountId ||
    !challenge.verifiedAt ||
    !challenge.resetTokenExpiresAt ||
    challenge.resetTokenExpiresAt <= now ||
    challenge.consumedAt
  ) {
    return jsonError("The reset session is invalid or has expired.", 400);
  }
  const accountType = challenge.accountType;
  const accountId = challenge.accountId;

  let minimumLength = 12;
  if (accountType === "ADMIN") {
    const policy = await prisma.systemSetting.findUnique({
      where: { key: "admin_password_min_length" },
      select: { value: true },
    });
    const configuredMinimum = Number(policy?.value);
    if (
      Number.isInteger(configuredMinimum) &&
      configuredMinimum >= 12 &&
      configuredMinimum <= 128
    ) {
      minimumLength = configuredMinimum;
    }
  }
  if (!isValidResetPassword(password, minimumLength)) {
    return jsonError(
      `Use a password with ${minimumLength}–128 characters, uppercase and lowercase letters, and a number.`,
      400,
    );
  }

  const newPasswordHash = await hashPassword(password);
  const requestMetadata = getAuditRequestMetadata(request);
  try {
    const updated = await prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetChallenge.updateMany({
        where: {
          id: challenge.id,
          resetTokenHash: hashPasswordResetToken(resetToken),
          verifiedAt: { not: null },
          consumedAt: null,
          resetTokenExpiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return false;

      let accountUpdated = 0;
      if (accountType === "ADMIN") {
        accountUpdated = (
          await transaction.adminUser.updateMany({
            where: { id: accountId },
            data: { passwordHash: newPasswordHash },
          })
        ).count;
        if (accountUpdated !== 1) {
          throw new Error("PASSWORD_RESET_ACCOUNT_MISSING");
        }
        await transaction.adminSession.deleteMany({
          where: { adminId: accountId },
        });
        await transaction.adminMfaChallenge.deleteMany({
          where: { adminId: accountId },
        });
      } else if (accountType === "AGENT") {
        accountUpdated = (
          await transaction.agent.updateMany({
            where: { id: accountId },
            data: { passwordHash: newPasswordHash },
          })
        ).count;
        if (accountUpdated !== 1) {
          throw new Error("PASSWORD_RESET_ACCOUNT_MISSING");
        }
        await transaction.agentSession.deleteMany({
          where: { agentId: accountId },
        });
        await transaction.agentMfaChallenge.deleteMany({
          where: { agentId: accountId },
        });
      } else {
        accountUpdated = (
          await transaction.marketplaceUser.updateMany({
            where: { id: accountId },
            data: { passwordHash: newPasswordHash },
          })
        ).count;
        if (accountUpdated !== 1) {
          throw new Error("PASSWORD_RESET_ACCOUNT_MISSING");
        }
        await transaction.marketplaceUserSession.deleteMany({
          where: { userId: accountId },
        });
      }

      await transaction.adminAuditEvent.create({
        data: {
          ...(accountType === "ADMIN"
            ? { adminId: accountId }
            : {}),
          actorName: "Account password reset",
          action: "PASSWORD_RESET_COMPLETED",
          resourceType:
            accountType === "ADMIN"
              ? "AdminUser"
              : accountType === "AGENT"
                ? "Agent"
                : "MarketplaceUser",
          resourceId: accountId,
          details: {
            accountType,
            sessionsRevoked: true,
            method: "EMAIL_OTP",
          },
          ...requestMetadata,
        },
      });
      return true;
    });

    if (!updated) {
      return jsonError("The reset session is invalid or has expired.", 400);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "PASSWORD_RESET_ACCOUNT_MISSING"
    ) {
      return jsonError("The reset session is invalid or has expired.", 400);
    }
    console.error("Password reset transaction failed.", error);
    return jsonError("Unable to reset the password right now.", 500);
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
