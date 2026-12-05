import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { findMongoSupportThread, updateMongoSupportThread } from "@/lib/mongo-support";

const statuses = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ threadId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "messages.manage"))) {
    return jsonError("You do not have permission to manage support.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This support update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Provide a valid conversation update.", 400);
  }
  if (!isRecord(body)) {
    return jsonError("Provide a valid conversation update.", 400);
  }
  const hasStatus = "status" in body;
  const hasAssignee = "assignedAdminId" in body;
  if (!hasStatus && !hasAssignee) {
    return jsonError("Provide a status or staff assignment.", 400);
  }

  const status =
    typeof body.status === "string"
      ? statuses.find((item) => item === body.status)
      : undefined;
  if (hasStatus && !status) {
    return jsonError("Choose a valid conversation status.", 400);
  }
  if (
    hasAssignee &&
    body.assignedAdminId !== null &&
    (typeof body.assignedAdminId !== "string" ||
      body.assignedAdminId.length < 1 ||
      body.assignedAdminId.length > 40)
  ) {
    return jsonError("Choose a valid support staff member.", 400);
  }
  const assignedAdminId =
    typeof body.assignedAdminId === "string"
      ? body.assignedAdminId
      : null;

  const { threadId } = await context.params;
  const prisma = getPrisma();
  const thread = await findMongoSupportThread(threadId);
  if (!thread) return jsonError("Conversation not found.", 404);
  const assignee = assignedAdminId
    ? await prisma.adminUser.findFirst({
          where: {
            id: assignedAdminId,
            OR: [
              { id: admin.id },
              {
                roles: {
                  some: {
                    role: {
                      permissions: {
                        some: { permission: { key: "messages.manage" } },
                      },
                    },
                  },
                },
              },
            ],
          },
          select: { id: true, name: true },
        })
      : null;
  if (assignedAdminId && !assignee) {
    return jsonError(
      "The selected staff member does not have Messages & Support access.",
      400,
    );
  }
  const update: { status?: (typeof statuses)[number]; assignedAdminId?: string | null } = {};
  if (status) update.status = status;
  if (hasAssignee) update.assignedAdminId = assignedAdminId;
  const changed = await updateMongoSupportThread(threadId, update);
  if (!changed) return jsonError("Conversation not found.", 404);

  await prisma.$transaction(async (transaction) => {
    if (status && thread.status !== status) {
      await transaction.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "SUPPORT_STATUS_CHANGED",
          resourceType: "SupportThread",
          resourceId: thread.id,
          details: { from: thread.status, to: status },
          ...getAuditRequestMetadata(request),
        },
      });
    }
    if (hasAssignee && thread.assignedAdminId !== assignedAdminId) {
      await transaction.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "SUPPORT_THREAD_ASSIGNED",
          resourceType: "SupportThread",
          resourceId: thread.id,
          details: {
            from: thread.assignedAdminId,
            to: assignedAdminId,
            assignedName: assignee?.name ?? null,
          },
          ...getAuditRequestMetadata(request),
        },
      });
    }
  });

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
