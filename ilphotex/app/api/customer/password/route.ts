import { NextRequest, NextResponse } from "next/server";
import {
  MARKETPLACE_SESSION_COOKIE,
} from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { hashSessionToken } from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in with a Customer account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This password update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter your current and new password.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return jsonError("Enter your current and new password.", 400);
  }
  const currentPassword =
    "currentPassword" in body && typeof body.currentPassword === "string"
      ? body.currentPassword
      : "";
  const newPassword =
    "newPassword" in body && typeof body.newPassword === "string"
      ? body.newPassword
      : "";
  if (
    !currentPassword ||
    newPassword.length < 12 ||
    newPassword.length > 128 ||
    !/[a-z]/.test(newPassword) ||
    !/[A-Z]/.test(newPassword) ||
    !/\d/.test(newPassword)
  ) {
    return jsonError(
      "Use a new password with 12–128 characters, upper- and lowercase letters, and a number.",
      400,
    );
  }

  const prisma = getPrisma();
  const account = await prisma.marketplaceUser.findUnique({
    where: { id: customer.id },
    select: { passwordHash: true },
  });
  if (
    !account?.passwordHash ||
    !(await verifyPassword(currentPassword, account.passwordHash))
  ) {
    return jsonError("Current password is incorrect.", 403);
  }
  const token = request.cookies.get(MARKETPLACE_SESSION_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) {
    return jsonError("Your session expired. Sign in again before changing your password.", 401);
  }
  const currentTokenHash = hashSessionToken(token);
  const newHash = await hashPassword(newPassword);
  const updated = await prisma.$transaction(async (transaction) => {
    const changed = await transaction.marketplaceUser.updateMany({
      where: { id: customer.id, passwordHash: account.passwordHash },
      data: { passwordHash: newHash },
    });
    if (changed.count !== 1) return false;
    await transaction.marketplaceUserSession.deleteMany({
      where: { userId: customer.id, tokenHash: { not: currentTokenHash } },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customer.name,
        action: "CUSTOMER_PASSWORD_CHANGED",
        resourceType: "MarketplaceUser",
        resourceId: customer.id,
        details: { actorRole: "Customer", otherSessionsRevoked: true },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!updated) {
    return jsonError("Password changed elsewhere. Sign in again and retry.", 409);
  }
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
