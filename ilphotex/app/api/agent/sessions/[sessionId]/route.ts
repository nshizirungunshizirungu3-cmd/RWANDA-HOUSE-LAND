import { NextRequest, NextResponse } from "next/server";
import {
  AGENT_SESSION_COOKIE,
  getPublicAccountSession,
} from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { hashSessionToken } from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  const account = await getPublicAccountSession();
  if (!account || account.type !== "agent" || account.status !== "APPROVED") {
    return jsonError("Sign in with an approved Agent account.", 401);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This session change is not allowed.", 403);
  }
  const token = request.cookies.get(AGENT_SESSION_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) {
    return jsonError("Your current session is invalid.", 401);
  }
  const { sessionId } = await context.params;
  const prisma = getPrisma();
  const currentTokenHash = hashSessionToken(token);
  const target = await prisma.agentSession.findFirst({
    where: { id: sessionId, agentId: account.id },
    select: { id: true, tokenHash: true },
  });
  if (!target) return jsonError("Session not found.", 404);
  if (target.tokenHash === currentTokenHash) {
    return jsonError("Sign out to end the current session.", 409);
  }
  const revoked = await prisma.$transaction(async (transaction) => {
    const deleted = await transaction.agentSession.deleteMany({
      where: { id: target.id, agentId: account.id },
    });
    if (!deleted.count) return false;
    await transaction.adminAuditEvent.create({
      data: {
        actorName: account.name,
        action: "AGENT_SESSION_REVOKED",
        resourceType: "AgentSession",
        resourceId: target.id,
        details: { actorRole: "Agent" },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!revoked) return jsonError("Session is no longer active.", 404);
  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
