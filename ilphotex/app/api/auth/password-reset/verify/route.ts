import { getPrisma } from "@/lib/prisma";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  matchesPasswordResetCode,
  PASSWORD_RESET_MAX_ATTEMPTS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from "@/lib/password-reset";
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
    return jsonError("This password reset verification is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter the email code.", 400);
  }
  if (
    !isRecord(body) ||
    typeof body.challengeToken !== "string" ||
    !/^[\da-f]{64}$/i.test(body.challengeToken) ||
    typeof body.code !== "string" ||
    !/^\d{6}$/.test(body.code)
  ) {
    return jsonError("Enter a valid six-digit code.", 400);
  }

  const prisma = getPrisma();
  const challenge = await prisma.passwordResetChallenge.findUnique({
    where: { tokenHash: hashPasswordResetToken(body.challengeToken) },
  });
  const now = new Date();
  if (
    !challenge ||
    challenge.expiresAt <= now ||
    challenge.consumedAt ||
    challenge.verifiedAt
  ) {
    return jsonError("The code is invalid or has expired.", 400);
  }
  if (challenge.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
    return jsonError("Too many incorrect codes. Request a new code.", 429);
  }

  const codeIsValid =
    Boolean(challenge.accountType && challenge.accountId) &&
    matchesPasswordResetCode(
      body.challengeToken,
      body.code,
      challenge.codeHash,
    );
  if (!codeIsValid) {
    await prisma.passwordResetChallenge.updateMany({
      where: {
        id: challenge.id,
        attempts: challenge.attempts,
        verifiedAt: null,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { attempts: { increment: 1 } },
    });
    return jsonError("The code is invalid or has expired.", 400);
  }

  const resetToken = createPasswordResetToken();
  const updated = await prisma.passwordResetChallenge.updateMany({
    where: {
      id: challenge.id,
      attempts: challenge.attempts,
      verifiedAt: null,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    data: {
      verifiedAt: now,
      resetTokenHash: hashPasswordResetToken(resetToken),
      resetTokenExpiresAt: new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_MS),
    },
  });
  if (updated.count !== 1) {
    return jsonError("The code is invalid or has expired.", 409);
  }

  return NextResponse.json(
    { success: true, resetToken },
    { headers: { "Cache-Control": "no-store" } },
  );
}
