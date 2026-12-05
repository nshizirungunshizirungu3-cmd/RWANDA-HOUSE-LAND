import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  createPasswordResetCode,
  createPasswordResetToken,
  hashPasswordResetCode,
  hashPasswordResetIdentifier,
  hashPasswordResetToken,
  PASSWORD_RESET_CODE_TTL_MS,
  PASSWORD_RESET_EMAIL_REQUEST_LIMIT,
  PASSWORD_RESET_EMAIL_WINDOW_MS,
  PASSWORD_RESET_IP_REQUEST_LIMIT,
  PASSWORD_RESET_IP_WINDOW_MS,
} from "@/lib/password-reset";
import { getPrisma } from "@/lib/prisma";
import { isSmtpConfigured, sendPasswordResetEmail } from "@/lib/smtp-email";
import { NextRequest, NextResponse } from "next/server";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function jsonSuccess(body: Record<string, unknown>) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return jsonError("This password reset request is not allowed.", 403);
  }
  if (!isSmtpConfigured()) {
    return jsonError("Password reset email is temporarily unavailable.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter the email address for your account.", 400);
  }
  if (!isRecord(body) || typeof body.email !== "string") {
    return jsonError("Enter the email address for your account.", 400);
  }

  const email = body.email.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return jsonError("Enter a valid email address.", 400);
  }

  const prisma = getPrisma();
  const now = new Date();
  const emailHash = hashPasswordResetIdentifier(email);
  const ipAddress = getAuditRequestMetadata(request).ipAddress;
  const ipHash = ipAddress ? hashPasswordResetIdentifier(ipAddress) : null;
  const emailWindowStart = new Date(
    now.getTime() - PASSWORD_RESET_EMAIL_WINDOW_MS,
  );
  const ipWindowStart = new Date(now.getTime() - PASSWORD_RESET_IP_WINDOW_MS);

  await prisma.passwordResetChallenge.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
  });

  const [emailRequestCount, ipRequestCount] = await Promise.all([
    prisma.passwordResetChallenge.count({
      where: { emailHash, createdAt: { gte: emailWindowStart } },
    }),
    ipHash
      ? prisma.passwordResetChallenge.count({
          where: { ipHash, createdAt: { gte: ipWindowStart } },
        })
      : Promise.resolve(0),
  ]);
  if (
    emailRequestCount >= PASSWORD_RESET_EMAIL_REQUEST_LIMIT ||
    ipRequestCount >= PASSWORD_RESET_IP_REQUEST_LIMIT
  ) {
    return jsonError("Too many reset requests. Try again later.", 429);
  }

  const [admins, agents, marketplaceUsers] = await Promise.all([
    prisma.adminUser.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    }),
    prisma.agent.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    }),
    prisma.marketplaceUser.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    }),
  ]);
  const matches = [
    ...admins.map(({ id }) => ({ accountType: "ADMIN" as const, accountId: id })),
    ...agents.map(({ id }) => ({ accountType: "AGENT" as const, accountId: id })),
    ...marketplaceUsers.map(({ id }) => ({
      accountType: "MARKETPLACE" as const,
      accountId: id,
    })),
  ];
  const account = matches.length === 1 ? matches[0] : null;
  const challengeToken = createPasswordResetToken();
  const code = createPasswordResetCode();
  const challenge = await prisma.$transaction(async (transaction) => {
    await transaction.passwordResetChallenge.updateMany({
      where: { emailHash, consumedAt: null },
      data: { consumedAt: now },
    });
    return transaction.passwordResetChallenge.create({
      data: {
        tokenHash: hashPasswordResetToken(challengeToken),
        emailHash,
        ipHash,
        accountType: account?.accountType ?? null,
        accountId: account?.accountId ?? null,
        codeHash: hashPasswordResetCode(challengeToken, code),
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_CODE_TTL_MS),
      },
    });
  });

  if (account) {
    try {
      await sendPasswordResetEmail(email, code);
    } catch (error) {
      const errorCode =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : undefined;
      console.error("Password reset email delivery failed.", {
        challengeId: challenge.id,
        errorType: error instanceof Error ? error.name : "Unknown",
        ...(errorCode ? { errorCode } : {}),
      });
      await prisma.passwordResetChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
    }
  }

  return jsonSuccess({
    success: true,
    challengeToken,
    message: "If an account exists for this email, a reset code has been sent.",
  });
}
