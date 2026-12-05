import { NextRequest, NextResponse } from "next/server";
import { getSignedInCustomer } from "@/lib/customer-support-auth";
import { findCustomerSupportThread } from "@/lib/support-chat-access";
import { getSupportPeerPresence, updateSupportPresence } from "@/lib/support-presence";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function getParticipant(threadId: string, customerId: string) {
  const thread = await findCustomerSupportThread(threadId, customerId);
  const agentId = thread?.agentId ?? thread?.listing?.assignedAgentId;
  if (!thread || !agentId) return null;
  return { ownKey: `customer:${customerId}`, peerKey: `agent:${agentId}` };
}

export async function GET(_request: Request, { params }: Props) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in to your Customer account.", 401);
  const { threadId } = await params;
  const participant = await getParticipant(threadId, customer.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  return getSupportPeerPresence(threadId, participant.peerKey);
}

export async function POST(request: NextRequest, { params }: Props) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in to your Customer account.", 401);
  const { threadId } = await params;
  const participant = await getParticipant(threadId, customer.id);
  if (!participant) return jsonError("Conversation not found.", 404);
  return updateSupportPresence(request, threadId, participant.ownKey);
}
