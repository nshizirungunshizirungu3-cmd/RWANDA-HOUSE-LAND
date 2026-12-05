import { NextRequest, NextResponse } from "next/server";
import {
  getSupportVoiceCallState,
  handleSupportVoiceCallAction,
} from "@/lib/support-voice-calls";
import {
  findGuestListingChat,
  GUEST_LISTING_CHAT_COOKIE,
} from "@/lib/guest-listing-chat";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function getParticipant(request: NextRequest, threadId: string) {
  const token = request.cookies.get(GUEST_LISTING_CHAT_COOKIE)?.value;
  const thread = await findGuestListingChat(threadId, token);
  if (!thread?.agentId) return null;
  return {
    thread,
    ownKey: `customer:${thread.id}`,
    peerKey: `agent:${thread.agentId}`,
  };
}

export async function GET(request: NextRequest, { params }: Props) {
  const { threadId } = await params;
  const participant = await getParticipant(request, threadId);
  if (!participant) return jsonError("This chat is no longer available.", 404);
  return getSupportVoiceCallState(threadId, participant);
}

export async function POST(request: NextRequest, { params }: Props) {
  const { threadId } = await params;
  const participant = await getParticipant(request, threadId);
  if (!participant) return jsonError("This chat is no longer available.", 404);
  return handleSupportVoiceCallAction(
    request,
    threadId,
    participant,
    participant.thread.status === "RESOLVED",
  );
}
