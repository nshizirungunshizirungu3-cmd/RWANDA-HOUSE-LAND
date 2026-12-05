import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sellerId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "sellers.manage"))) {
    return jsonError("You do not have permission to assign sellers.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This assignment update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Choose an agent or remove the current assignment.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("agentId" in body) ||
    (body.agentId !== null &&
      (typeof body.agentId !== "string" || body.agentId.length > 100))
  ) {
    return jsonError("Choose a valid agent.", 400);
  }

  const agentId = body.agentId;
  const { sellerId } = await context.params;
  const prisma = getPrisma();
  const seller = await prisma.marketplaceUser.findFirst({
    where: { id: sellerId, role: "SELLER" },
    select: { id: true, sellerStatus: true },
  });
  if (!seller || seller.sellerStatus !== "APPROVED") {
    return jsonError("Only approved sellers can be assigned an agent.", 409);
  }

  if (agentId) {
    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
      select: { id: true, status: true },
    });
    if (!agent || agent.status !== "APPROVED") {
      return jsonError("Choose an approved agent.", 400);
    }
  }

  try {
    await prisma.$transaction(
      async (transaction) => {
        const activeAssignment =
          await transaction.sellerAgentAssignment.findFirst({
            where: { sellerId: seller.id, status: "ACTIVE" },
            select: { id: true, agentId: true },
          });
        if (activeAssignment?.agentId === agentId) {
          return;
        }

        if (activeAssignment) {
          await transaction.sellerAgentAssignment.update({
            where: { id: activeAssignment.id },
            data: { status: "ENDED", endedAt: new Date() },
          });
        }

        if (agentId) {
          await transaction.sellerAgentAssignment.create({
            data: {
              sellerId: seller.id,
              agentId,
              assignedByAdminId: admin.id,
            },
          });
        }
        await transaction.adminAuditEvent.create({
          data: {
            adminId: admin.id,
            actorName: admin.name,
            action: agentId ? "SELLER_AGENT_ASSIGNED" : "SELLER_AGENT_UNASSIGNED",
            resourceType: "seller",
            resourceId: seller.id,
            details: {
              previousAgentId: activeAssignment?.agentId ?? null,
              agentId: agentId ?? null,
            },
            ipAddress:
              request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
              null,
            userAgent: request.headers.get("user-agent"),
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (isSerializationConflict(error)) {
      return jsonError("The assignment changed. Refresh and try again.", 409);
    }
    throw error;
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
