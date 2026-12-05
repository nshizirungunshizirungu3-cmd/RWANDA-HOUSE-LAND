import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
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
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  try {
    const requests = await getPrisma().sellerAgentAssignmentRequest.findMany({
      where: { agentId: agent.id },
      orderBy: { requestedAt: "desc" },
      take: 50,
      select: {
        id: true,
        status: true,
        requestedAt: true,
        respondedAt: true,
        seller: { select: { publicId: true, name: true } },
      },
    });
    return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingAssignmentRequestTable(error)) return unavailableResponse(error);
    throw error;
  }
}

export async function POST(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This assignment request is not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a Seller ID.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body) ||
    !("sellerId" in body) || typeof body.sellerId !== "string") {
    return jsonError("Enter a valid Seller ID.", 400);
  }
  const sellerPublicId = body.sellerId.trim();
  if (!sellerPublicId || sellerPublicId.length > 100) return jsonError("Enter a valid Seller ID.", 400);

  try {
    const result = await getPrisma().$transaction(async (transaction) => {
      const seller = await transaction.marketplaceUser.findFirst({
        where: {
          publicId: sellerPublicId,
          role: "SELLER",
          sellerStatus: "APPROVED",
          isActive: true,
        },
        select: { id: true, publicId: true, name: true },
      });
      if (!seller) return { error: "No active approved Seller was found for that Seller ID.", status: 404 };

      const activeAssignment = await transaction.sellerAgentAssignment.findFirst({
        where: { sellerId: seller.id, status: "ACTIVE" },
        select: { agentId: true },
      });
      if (activeAssignment?.agentId === agent.id) {
        return { error: "This Seller is already assigned to you.", status: 409 };
      }

      const existingRequest = await transaction.sellerAgentAssignmentRequest.findFirst({
        where: { sellerId: seller.id, agentId: agent.id, status: "PENDING" },
        select: { id: true },
      });
      if (existingRequest) {
        return {
          success: true,
          alreadyPending: true,
          requestId: existingRequest.id,
          seller: { publicId: seller.publicId, name: seller.name },
        };
      }

      const assignmentRequest = await transaction.sellerAgentAssignmentRequest.create({
        data: { sellerId: seller.id, agentId: agent.id },
        select: { id: true },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: agent.name,
          action: "AGENT_SELLER_ASSIGNMENT_REQUESTED",
          resourceType: "SellerAgentAssignmentRequest",
          resourceId: assignmentRequest.id,
          details: { agentId: agent.id, sellerId: seller.id, sellerPublicId: seller.publicId },
          ...getAuditRequestMetadata(request),
        },
      });
      return {
        success: true,
        alreadyPending: false,
        requestId: assignmentRequest.id,
        seller: { publicId: seller.publicId, name: seller.name },
      };
    }, { isolationLevel: "Serializable" });

    if ("error" in result) return jsonError(result.error ?? "Could not create assignment request.", result.status ?? 400);
    return NextResponse.json(result, { status: result.alreadyPending ? 200 : 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isMissingAssignmentRequestTable(error)) return unavailableResponse(error);
    if (isSerializationConflict(error)) return jsonError("The Seller assignment changed. Refresh and try again.", 409);
    throw error;
  }
}
