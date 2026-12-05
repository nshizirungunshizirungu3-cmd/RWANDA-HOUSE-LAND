import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { findAgentSupportThread, hasActiveSellerAgent } from "@/lib/support-chat-access";
import { getSupportPeerPresence, updateSupportPresence } from "@/lib/support-presence";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function getParticipant(threadId: string, agentId: string) {
  const thread = await findAgentSupportThread(threadId, agentId);
  if (!thread) return null;
  if (thread.channel === "SELLER") {
    if (!thread.sellerId || !(await hasActiveSellerAgent(thread.sellerId, agentId))) return null;
    return {
      thread,
      ownKey: `agent:${agentId}`,
      peerKey: `seller:${thread.sellerId}`,
    };
  }
  const assignedAgentId = thread.agentId ?? thread.listing?.assignedAgentId;
  if (thread.channel !== "CUSTOMER" || !thread.customerId || assignedAgentId !== agentId) return null;
  return {
    thread,
    ownKey: `agent:${agentId}`,
    peerKey: `customer:${thread.customerId}`,
  };
}

export async function GET(_request: Request, { params }: Props) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  const { threadId } = await params;
  const participant = await getParticipant(threadId, agent.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  return participant.peerKey
    ? getSupportPeerPresence(threadId, participant.peerKey)
    : NextResponse.json({ online: false, typing: false, lastSeenAt: null }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, { params }: Props) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  const { threadId } = await params;
  if (!(await getParticipant(threadId, agent.id))) return jsonError("Conversation not found.", 404);
  return updateSupportPresence(request, threadId, `agent:${agent.id}`);
}
