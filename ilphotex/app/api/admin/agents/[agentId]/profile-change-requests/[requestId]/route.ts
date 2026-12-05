import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission, isSuperAdmin } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { parseAgentProfileChanges } from "@/lib/agent-profile-changes";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ agentId: string; requestId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "agents.manage"))) {
    return jsonError("You do not have permission to manage agents.", 403);
  }
  if (!(await isSuperAdmin(admin.id))) {
    return jsonError("Only a Super Admin can review profile change requests.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This profile change review is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a valid profile change review action.", 400);
  }
  if (
    !isRecord(body) ||
    (body.action !== "APPROVE" && body.action !== "REJECT") ||
    Object.keys(body).some((key) => !["action", "reviewNote"].includes(key)) ||
    ("reviewNote" in body && typeof body.reviewNote !== "string")
  ) {
    return jsonError("Choose whether to approve or reject this request.", 400);
  }
  const reviewNote =
    typeof body.reviewNote === "string" ? body.reviewNote.trim() : "";
  if (reviewNote.length > 500) {
    return jsonError("Review note must be 500 characters or fewer.", 400);
  }
  if (body.action === "REJECT" && reviewNote.length < 5) {
    return jsonError("Enter a rejection reason between 5 and 500 characters.", 400);
  }

  const { agentId, requestId } = await context.params;
  const prisma = getPrisma();
  const changeRequest = await prisma.agentProfileChangeRequest.findFirst({
    where: { id: requestId, agentId },
    select: {
      id: true,
      status: true,
      requestedChanges: true,
    },
  });
  if (!changeRequest) return jsonError("Profile change request not found.", 404);
  if (changeRequest.status !== "PENDING") {
    return jsonError("This profile change request has already been reviewed.", 409);
  }

  const parsedChanges =
    body.action === "APPROVE"
      ? parseAgentProfileChanges(changeRequest.requestedChanges)
      : null;
  if (body.action === "APPROVE" && !parsedChanges?.ok) {
    return jsonError(
      parsedChanges?.error ?? "This request contains invalid profile changes.",
      400,
    );
  }
  const changes = parsedChanges?.ok ? parsedChanges.changes : null;

  try {
    const outcome = await prisma.$transaction(async (transaction) => {
      if (body.action === "APPROVE" && changes?.email) {
        const [existingAgent, existingMarketplaceUser, existingAdmin] =
          await Promise.all([
            transaction.agent.findFirst({
              where: { email: changes.email, id: { not: agentId } },
              select: { id: true },
            }),
            transaction.marketplaceUser.findFirst({
              where: { email: changes.email },
              select: { id: true },
            }),
            transaction.adminUser.findFirst({
              where: { email: changes.email },
              select: { id: true },
            }),
          ]);
        if (existingAgent || existingMarketplaceUser || existingAdmin) {
          return "email_conflict" as const;
        }
      }

      const updatedRequest =
        await transaction.agentProfileChangeRequest.updateMany({
          where: { id: requestId, agentId, status: "PENDING" },
          data: {
            status: body.action === "APPROVE" ? "APPROVED" : "REJECTED",
            activeAgentId: null,
            reviewedByAdminId: admin.id,
            reviewNote: reviewNote || null,
            reviewedAt: new Date(),
          },
        });
      if (updatedRequest.count !== 1) return "already_reviewed" as const;

      if (body.action === "APPROVE" && changes) {
        await transaction.agent.update({ where: { id: agentId }, data: changes });
      }
      await transaction.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action:
            body.action === "APPROVE"
              ? "AGENT_PROFILE_CHANGE_APPROVED"
              : "AGENT_PROFILE_CHANGE_REJECTED",
          resourceType: "agent",
          resourceId: agentId,
          details: {
            requestId,
            changedFields: body.action === "APPROVE" ? Object.keys(changes ?? {}) : [],
            reviewNote: reviewNote || null,
          },
          ...getAuditRequestMetadata(request),
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
            null,
          userAgent: request.headers.get("user-agent"),
        },
      });
      return "success" as const;
    });

    if (outcome === "email_conflict") {
      return jsonError("That email is already used by another account.", 409);
    }
    if (outcome === "already_reviewed") {
      return jsonError("This profile change request has already been reviewed.", 409);
    }
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return jsonError("That email is already used by another account.", 409);
    }
    throw error;
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
