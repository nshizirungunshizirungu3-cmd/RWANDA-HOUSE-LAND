import { NextRequest, NextResponse } from "next/server";
import { findSellerSupportThread } from "@/lib/support-chat-access";
import { getSupportPeerPresence, updateSupportPresence } from "@/lib/support-presence";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import { getPrisma } from "@/lib/prisma";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function getParticipantKeys(threadId: string, sellerId: string) {
  const thread = await findSellerSupportThread(threadId, sellerId);
  if (!thread) return null;
  const activeAssignment = await getPrisma().sellerAgentAssignment.findFirst({
    where: { sellerId, status: "ACTIVE" },
    orderBy: { assignedAt: "desc" },
    select: { agentId: true },
  });
  const agentId = activeAssignment?.agentId === thread.agentId ? activeAssignment.agentId : null;
  return { thread, peerKey: agentId ? `agent:${agentId}` : "" };
}

export async function GET(_request: Request, { params }: Props) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  const { threadId } = await params;
  const participant = await getParticipantKeys(threadId, seller.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  return participant.peerKey
    ? getSupportPeerPresence(threadId, participant.peerKey)
    : NextResponse.json({ online: false, typing: false, lastSeenAt: null }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, { params }: Props) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  const { threadId } = await params;
  const participant = await getParticipantKeys(threadId, seller.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  if (!participant.peerKey) return jsonError("Request an Agent assignment to activate chat presence.", 409);
  return updateSupportPresence(request, threadId, `seller:${seller.id}`);
}
