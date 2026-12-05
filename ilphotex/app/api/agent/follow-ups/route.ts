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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This reminder request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a reminder and follow-up date.", 400);
  }
  if (!isRecord(body)) {
    return jsonError("Enter a reminder and follow-up date.", 400);
  }
  const sellerAssignmentId =
    typeof body.sellerAssignmentId === "string"
      ? body.sellerAssignmentId
      : "";
  const customerInquiryId =
    typeof body.customerInquiryId === "string"
      ? body.customerInquiryId
      : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  const dueAtText = typeof body.dueAt === "string" ? body.dueAt : "";
  const dueAt = new Date(dueAtText);
  if (
    Boolean(sellerAssignmentId) === Boolean(customerInquiryId) ||
    note.length < 3 ||
    note.length > 500 ||
    !dueAtText ||
    Number.isNaN(dueAt.getTime())
  ) {
    return jsonError("Choose one assigned record and enter a valid reminder.", 400);
  }

  const prisma = getPrisma();
  if (sellerAssignmentId) {
    const assignment = await prisma.sellerAgentAssignment.findFirst({
      where: {
        id: sellerAssignmentId,
        agentId: agent.id,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (!assignment) return jsonError("This seller is not assigned to you.", 404);
  } else {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: {
        id: customerInquiryId,
        assignedAgentId: agent.id,
        status: { in: ["OPEN", "ASSIGNED"] },
      },
      select: { id: true },
    });
    if (!inquiry) return jsonError("This inquiry is not assigned to you.", 404);
  }

  const followUp = await prisma.$transaction(async (transaction) => {
    const created = await transaction.agentFollowUp.create({
      data: {
        agentId: agent.id,
        sellerAssignmentId: sellerAssignmentId || null,
        customerInquiryId: customerInquiryId || null,
        note,
        dueAt,
      },
      select: { id: true },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_FOLLOW_UP_CREATED",
        resourceType: "AgentFollowUp",
        resourceId: created.id,
        details: {
          actorRole: "Agent",
          ...(sellerAssignmentId ? { sellerAssignmentId } : { customerInquiryId }),
          dueAt: dueAt.toISOString(),
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return created;
  });

  return NextResponse.json(
    { success: true, id: followUp.id },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
