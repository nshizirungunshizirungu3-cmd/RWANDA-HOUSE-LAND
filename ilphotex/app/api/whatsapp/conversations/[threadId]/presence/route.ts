import { NextRequest, NextResponse } from "next/server";
import { getSupportPeerPresence, updateSupportPresence } from "@/lib/support-presence";
import { findWhatsAppThread, getWhatsAppIdentity, getWhatsAppParticipantKeys } from "@/lib/whatsapp-chat";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function getParticipant(threadId: string) {
  const identity = await getWhatsAppIdentity();
  if (!identity) return null;
  const thread = await findWhatsAppThread(threadId, identity);
  if (!thread) return null;
  return { identity, ...getWhatsAppParticipantKeys(identity, thread.peer) };
}

export async function GET(_request: Request, { params }: Props) {
  const { threadId } = await params;
  const participant = await getParticipant(threadId);
  if (!participant) return jsonError("Conversation not found.", 404);
  return getSupportPeerPresence(threadId, participant.peerKey);
}

export async function POST(request: NextRequest, { params }: Props) {
  const { threadId } = await params;
  const participant = await getParticipant(threadId);
  if (!participant) return jsonError("Conversation not found.", 404);
  return updateSupportPresence(request, threadId, participant.ownKey);
}
