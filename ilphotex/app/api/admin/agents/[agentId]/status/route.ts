import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const agentStatuses = [
  "PENDING",
  "SHORTLISTED",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
] as const;
type AgentStatus = (typeof agentStatuses)[number];

function isAgentStatus(value: unknown): value is AgentStatus {
  return (
    typeof value === "string" &&
    agentStatuses.some((status) => status === value)
  );
}

function canTransition(from: AgentStatus, to: AgentStatus) {
  if (from === "PENDING") {
    return (
      to === "SHORTLISTED" || to === "APPROVED" || to === "REJECTED"
    );
  }
  if (from === "SHORTLISTED") {
    return to === "PENDING" || to === "APPROVED" || to === "REJECTED";
  }
  if (from === "APPROVED") return to === "SUSPENDED";
  if (from === "REJECTED") return to === "PENDING";
  if (from === "SUSPENDED") return to === "APPROVED";
  return false;
}

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ agentId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "agents.manage"))) {
    return jsonError("You do not have permission to manage agents.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This agent status update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a valid agent review action.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    !isAgentStatus(body.status)
  ) {
    return jsonError("Choose a valid agent status.", 400);
  }

  const nextStatus = body.status;
  const reason =
    "reason" in body && typeof body.reason === "string"
      ? body.reason.trim()
      : "";
  if (
    (nextStatus === "REJECTED" || nextStatus === "SUSPENDED") &&
    (reason.length < 5 || reason.length > 500)
  ) {
    return jsonError("Enter a reason between 5 and 500 characters.", 400);
  }
  if (reason.length > 500) {
    return jsonError("Reason must be 500 characters or fewer.", 400);
  }

  const { agentId } = await context.params;
  const prisma = getPrisma();
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    select: {
      id: true,
      status: true,
      country: true,
      province: true,
      district: true,
      sector: true,
      cell: true,
      village: true,
    },
  });
  if (!agent) {
    return jsonError("Agent not found.", 404);
  }
  if (!canTransition(agent.status, nextStatus)) {
    return jsonError("This agent cannot be changed to that status.", 409);
  }

  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.agent.updateMany({
      where: { id: agent.id, status: agent.status },
      data: { status: nextStatus },
    });
    if (result.count !== 1) {
      return false;
    }

    await transaction.agentStatusHistory.create({
      data: {
        agentId: agent.id,
        adminId: admin.id,
        fromStatus: agent.status,
        toStatus: nextStatus,
        reason: reason || null,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "AGENT_STATUS_CHANGED",
        resourceType: "agent",
        resourceId: agent.id,
        details: {
          from: agent.status,
          to: nextStatus,
          reason: reason || null,
          workLocation: {
            country: agent.country,
            province: agent.province,
            district: agent.district,
            sector: agent.sector,
            cell: agent.cell,
            village: agent.village,
          },
        },
        ...getAuditRequestMetadata(request),
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          null,
        userAgent: request.headers.get("user-agent"),
      },
    });
    return true;
  });
  if (!updated) {
    return jsonError("This agent changed. Refresh and try again.", 409);
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
