import { NextRequest, NextResponse } from "next/server";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function isSerializationConflict(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
}

function isMissingAssignmentRequestTable(error: unknown) {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2021" &&
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null &&
    "modelName" in error.meta &&
    error.meta.modelName === "SellerAgentAssignmentRequest";
}

function unavailableResponse(error: unknown) {
  console.error("Seller-Agent assignment request table is missing.", error);
  return jsonError("Assignment requests are unavailable.", 503);
}

export async function GET() {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  try {
    const requests = await getPrisma().sellerAgentAssignmentRequest.findMany({
      where: { sellerId: seller.id },
      orderBy: { requestedAt: "desc" },
      take: 50,
      select: {
        id: true,
        status: true,
        requestedAt: true,
        respondedAt: true,
        agent: { select: { publicId: true, name: true } },
      },
    });
    return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingAssignmentRequestTable(error)) return unavailableResponse(error);
    throw error;
  }
}

export async function POST(request: NextRequest) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This assignment decision is not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Choose an assignment request and response.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body) ||
    !("requestId" in body) || typeof body.requestId !== "string" ||
    !("decision" in body) || (body.decision !== "accept" && body.decision !== "decline")) {
    return jsonError("Choose a valid assignment request and response.", 400);
  }
  const requestId = body.requestId.trim();
  if (!requestId || requestId.length > 100) return jsonError("Choose a valid assignment request.", 400);

  try {
    const result = await getPrisma().$transaction(async (transaction) => {
      const currentSeller = await transaction.marketplaceUser.findFirst({
        where: { id: seller.id, role: "SELLER", sellerStatus: "APPROVED", isActive: true },
        select: { id: true },
      });
      if (!currentSeller) return { error: "Your Seller account is not eligible to approve assignments.", status: 403 };

      const assignmentRequest = await transaction.sellerAgentAssignmentRequest.findFirst({
        where: { id: requestId, sellerId: seller.id },
        select: {
          id: true,
          status: true,
          agentId: true,
          agent: { select: { status: true } },
        },
      });
      if (!assignmentRequest) return { error: "Assignment request not found.", status: 404 };
      if (assignmentRequest.status !== "PENDING") {
        return { error: "This assignment request has already been answered.", status: 409 };
      }

      const respondedAt = new Date();
      if (body.decision === "decline") {
        await transaction.sellerAgentAssignmentRequest.update({
          where: { id: assignmentRequest.id },
          data: { status: "DECLINED", respondedAt },
        });
        await transaction.adminAuditEvent.create({
          data: {
            actorName: seller.name,
            action: "SELLER_AGENT_ASSIGNMENT_REQUEST_DECLINED",
            resourceType: "SellerAgentAssignmentRequest",
            resourceId: assignmentRequest.id,
            details: { sellerId: seller.id, agentId: assignmentRequest.agentId },
            ...getAuditRequestMetadata(request),
          },
        });
        return { success: true, decision: "declined" as const };
      }

      if (assignmentRequest.agent.status !== "APPROVED") {
        return { error: "This Agent is no longer approved. The request cannot be accepted.", status: 409 };
      }

      const activeAssignments = await transaction.sellerAgentAssignment.findMany({
        where: { sellerId: seller.id, status: "ACTIVE" },
        select: { id: true, agentId: true },
      });
      const alreadyAssigned = activeAssignments.some((assignment) => assignment.agentId === assignmentRequest.agentId);
      if (!alreadyAssigned) {
        await transaction.sellerAgentAssignment.updateMany({
          where: { sellerId: seller.id, status: "ACTIVE" },
          data: { status: "ENDED", endedAt: respondedAt },
        });
        await transaction.sellerAgentAssignment.create({
          data: {
            sellerId: seller.id,
            agentId: assignmentRequest.agentId,
            assignedByAdminId: null,
          },
        });
      }
      await transaction.sellerAgentAssignmentRequest.update({
        where: { id: assignmentRequest.id },
        data: { status: "ACCEPTED", respondedAt },
      });
      await transaction.sellerAgentAssignmentRequest.updateMany({
        where: {
          sellerId: seller.id,
          status: "PENDING",
          id: { not: assignmentRequest.id },
        },
        data: { status: "DECLINED", respondedAt },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: seller.name,
          action: "SELLER_AGENT_ASSIGNMENT_REQUEST_ACCEPTED",
          resourceType: "SellerAgentAssignmentRequest",
          resourceId: assignmentRequest.id,
          details: {
            sellerId: seller.id,
            agentId: assignmentRequest.agentId,
            reassigned: activeAssignments.some((assignment) => assignment.agentId !== assignmentRequest.agentId),
          },
          ...getAuditRequestMetadata(request),
        },
      });
      return { success: true, decision: "accepted" as const };
    }, { isolationLevel: "Serializable" });

    if ("error" in result) return jsonError(result.error ?? "Could not save your decision.", result.status ?? 400);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingAssignmentRequestTable(error)) return unavailableResponse(error);
    if (isSerializationConflict(error)) return jsonError("Assignment requests changed. Refresh and try again.", 409);
    throw error;
  }
}
