import { NextRequest, NextResponse } from "next/server";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import {
  createMongoSupportMessage,
  deleteMongoSupportThread,
  insertMongoSupportThread,
} from "@/lib/mongo-support";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This conversation request is not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a message to start the conversation.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return jsonError("Enter a message to start the conversation.", 400);
  }
  const message = "message" in body && typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 4000) {
    return jsonError("Your first message must be between 1 and 4,000 characters.", 400);
  }

  const prisma = getPrisma();
  const assignment = await prisma.sellerAgentAssignment.findFirst({
    where: { sellerId: seller.id, status: "ACTIVE" },
    orderBy: { assignedAt: "desc" },
    select: { agentId: true },
  });
  if (!assignment) {
    return jsonError("There is no active Agent assigned to your account.", 409);
  }

  const thread = await insertMongoSupportThread({
    channel: "SELLER",
    status: "OPEN",
    sellerId: seller.id,
    agentId: assignment.agentId,
    subject: `Message with ${seller.name}'s Agent`,
  });
  try {
    await createMongoSupportMessage({
      threadId: thread.id,
      authorType: "SELLER",
      marketplaceUserId: seller.id,
      body: message,
    });
    await prisma.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_AGENT_CONVERSATION_STARTED",
        resourceType: "SupportThread",
        resourceId: thread.id,
        details: { actorRole: "Seller", agentId: assignment.agentId },
        ...getAuditRequestMetadata(request),
      },
    });
  } catch (error) {
    await deleteMongoSupportThread(thread.id);
    throw error;
  }

  return NextResponse.json(
    { success: true, publicId: thread.publicId },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
