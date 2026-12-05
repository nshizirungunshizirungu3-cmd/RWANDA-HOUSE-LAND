import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ followUpId: string }> },
) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This reminder update is not allowed.", 403);
  }

  const { followUpId } = await context.params;
  const prisma = getPrisma();
  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.agentFollowUp.updateMany({
      where: { id: followUpId, agentId: agent.id, completedAt: null },
      data: { completedAt: new Date() },
    });
    if (result.count !== 1) return false;
    await transaction.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_FOLLOW_UP_COMPLETED",
        resourceType: "AgentFollowUp",
        resourceId: followUpId,
        details: { actorRole: "Agent" },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!updated) return jsonError("Reminder not found or already completed.", 404);

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
