import { NextRequest, NextResponse } from "next/server";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import { findSellerSupportThread } from "@/lib/support-chat-access";
import { getSupportVoiceCallState, handleSupportVoiceCallAction } from "@/lib/support-voice-calls";
import { getPrisma } from "@/lib/prisma";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function getParticipant(threadId: string, sellerId: string) {
  const thread = await findSellerSupportThread(threadId, sellerId);
  if (!thread) return null;
  const activeAssignment = await getPrisma().sellerAgentAssignment.findFirst({
    where: { sellerId, status: "ACTIVE" },
    orderBy: { assignedAt: "desc" },
    select: { agentId: true },
  });
  const agentId = activeAssignment?.agentId === thread.agentId ? activeAssignment.agentId : null;
  return {
    thread,
    ownKey: `seller:${sellerId}`,
    peerKey: agentId ? `agent:${agentId}` : "",
  };
}

export async function GET(_request: Request, { params }: Props) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  const { threadId } = await params;
  const participant = await getParticipant(threadId, seller.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  return getSupportVoiceCallState(threadId, participant);
}

export async function POST(request: NextRequest, { params }: Props) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  const { threadId } = await params;
  const participant = await getParticipant(threadId, seller.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  if (!participant.peerKey) {
    let action: unknown;
    try {
      const body: unknown = await request.clone().json();
      action = typeof body === "object" && body !== null && !Array.isArray(body) && "action" in body
        ? body.action
        : null;
    } catch {
      action = null;
    }
    if (action === "start" || action === "accept" || action === "signal") {
      return jsonError("Request an Agent assignment before starting or answering calls.", 409);
    }
  }
  return handleSupportVoiceCallAction(request, threadId, participant, participant.thread.status === "RESOLVED");
}
