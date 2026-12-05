import { NextRequest, NextResponse } from "next/server";
import { AGENT_SESSION_COOKIE, getPublicAccountSession } from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { hashSessionToken } from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";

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
  const account = await getPublicAccountSession();
  if (!account || account.type !== "agent" || account.status !== "APPROVED") {
    return jsonError("Sign in with an approved Agent account.", 401);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This password update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter your current and new password.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter your current and new password.", 400);
  const currentPassword =
    typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (
    !currentPassword ||
    newPassword.length < 12 ||
    newPassword.length > 128 ||
    !/[a-z]/.test(newPassword) ||
    !/[A-Z]/.test(newPassword) ||
    !/\d/.test(newPassword)
  ) {
    return jsonError("Use a new password with 12–128 characters, upper- and lowercase letters, and a number.", 400);
  }

  const prisma = getPrisma();
  const agent = await prisma.agent.findUnique({
    where: { id: account.id },
    select: { passwordHash: true },
  });
  if (!agent?.passwordHash || !(await verifyPassword(currentPassword, agent.passwordHash))) {
    return jsonError("Current password is incorrect.", 403);
  }
  const newHash = await hashPassword(newPassword);
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value;
  const currentTokenHash =
    token && /^[\da-f]{64}$/i.test(token) ? hashSessionToken(token) : "";
  const updated = await prisma.$transaction(async (transaction) => {
    const changed = await transaction.agent.updateMany({
      where: { id: account.id, passwordHash: agent.passwordHash },
      data: { passwordHash: newHash },
    });
    if (changed.count !== 1) return false;
    await transaction.agentSession.deleteMany({
      where: {
        agentId: account.id,
        ...(currentTokenHash ? { tokenHash: { not: currentTokenHash } } : {}),
      },
    });
    await transaction.agentMfaChallenge.deleteMany({
      where: { agentId: account.id },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: account.name,
        action: "AGENT_PASSWORD_CHANGED",
        resourceType: "Agent",
        resourceId: account.id,
        details: { actorRole: "Agent", otherSessionsRevoked: true },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!updated) {
    return jsonError("Password changed elsewhere. Sign in again and retry.", 409);
  }
  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
