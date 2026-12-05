import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  createMongoSupportCall,
  createMongoSupportCallSignal,
  deleteMongoSupportCallSignals,
  findActiveMongoSupportCall,
  findMongoSupportCall,
  listMongoSupportCallSignals,
  listStaleMongoSupportCalls,
  updateMongoSupportCall,
} from "@/lib/mongo-support";

type CallParticipant = {
  ownKey: string;
  peerKey: string;
};

function noStoreJson(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function expireStaleCalls(threadId: string, now: Date) {
  const staleCalls = await listStaleMongoSupportCalls(threadId, now);
  if (!staleCalls.length) return;
  const staleIds: string[] = [];
  for (const call of staleCalls) {
    const updated = await updateMongoSupportCall(
      call.id,
      {
        status: call.status === "RINGING" ? "MISSED" : "ENDED",
        endedAt: now,
      },
      call.status,
    );
    if (updated) staleIds.push(call.id);
  }
  await deleteMongoSupportCallSignals(staleIds);
}

export async function getSupportVoiceCallState(
  threadId: string,
  participant: CallParticipant,
) {
  const now = new Date();
  await expireStaleCalls(threadId, now);
  let call = await findActiveMongoSupportCall(threadId, participant.ownKey);
  if (call?.status === "ACTIVE" && now.getTime() - call.updatedAt.getTime() > 15_000) {
    await updateMongoSupportCall(call.id, { updatedAt: now }, "ACTIVE");
    call = { ...call, updatedAt: now };
  }
  if (!call) return noStoreJson({ call: null });
  const signals = await listMongoSupportCallSignals(call.id, participant.ownKey);
  return noStoreJson({
    call: {
      id: call.id,
      callerKey: call.callerKey,
      calleeKey: call.calleeKey,
      status: call.status,
      mediaMode: call.mediaMode,
      signals,
    },
  });
}

export async function handleSupportVoiceCallAction(
  request: NextRequest,
  threadId: string,
  participant: CallParticipant,
  resolved: boolean,
) {
  if (!isSameOriginMutation(request)) {
    return noStoreJson({ error: "This call request is not allowed." }, 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Invalid call request." }, 400);
  }
  if (!isRecord(body) || typeof body.action !== "string") {
    return noStoreJson({ error: "Invalid call request." }, 400);
  }

  if (body.action === "start") {
    if (resolved) return noStoreJson({ error: "This conversation is resolved." }, 409);
    if (!participant.peerKey) {
      return noStoreJson({ error: "No assigned Agent is available for a call." }, 409);
    }
    if (body.mediaMode !== "AUDIO" && body.mediaMode !== "VIDEO") {
      return noStoreJson({ error: "Choose voice or video before starting a call." }, 400);
    }
    await expireStaleCalls(threadId, new Date());
    if (await findActiveMongoSupportCall(threadId)) {
      return noStoreJson({ error: "A call is already in progress." }, 409);
    }
    const call = await createMongoSupportCall({
      threadId,
      callerKey: participant.ownKey,
      calleeKey: participant.peerKey,
      status: "RINGING",
      mediaMode: body.mediaMode,
    });
    return noStoreJson(
      { call: { id: call.id, status: call.status, mediaMode: call.mediaMode } },
      201,
    );
  }

  const callId = typeof body.callId === "string" ? body.callId : "";
  if (!callId || callId.length > 100) {
    return noStoreJson({ error: "Choose a valid call." }, 400);
  }
  const call = await findMongoSupportCall(callId, threadId, participant.ownKey);
  if (!call) return noStoreJson({ error: "Call not found." }, 404);

  if (body.action === "accept" || body.action === "reject") {
    if (call.calleeKey !== participant.ownKey || call.status !== "RINGING") {
      return noStoreJson({ error: "This call can no longer be answered." }, 409);
    }
    const status = body.action === "accept" ? "ACTIVE" : "REJECTED";
    const updated = await updateMongoSupportCall(
      call.id,
      { status, ...(status === "REJECTED" ? { endedAt: new Date() } : {}) },
      "RINGING",
    );
    if (!updated) return noStoreJson({ error: "This call can no longer be answered." }, 409);
    if (status === "REJECTED") await deleteMongoSupportCallSignals([call.id]);
    return noStoreJson({ success: true, status });
  }

  if (body.action === "end") {
    if (call.status !== "RINGING" && call.status !== "ACTIVE") {
      return noStoreJson({ success: true, status: call.status });
    }
    const updated = await updateMongoSupportCall(
      call.id,
      { status: "ENDED", endedAt: new Date() },
      call.status,
    );
    if (!updated) return noStoreJson({ success: true, status: call.status });
    await deleteMongoSupportCallSignals([call.id]);
    return noStoreJson({ success: true, status: "ENDED" });
  }

  if (body.action === "signal") {
    const kind = body.kind;
    if (kind !== "OFFER" && kind !== "ANSWER" && kind !== "ICE_CANDIDATE") {
      return noStoreJson({ error: "Invalid call signal." }, 400);
    }
    if (!isRecord(body.payload)) {
      return noStoreJson({ error: "Invalid call signal." }, 400);
    }
    const payloadJson = JSON.stringify(body.payload);
    if (payloadJson.length > 20_000) {
      return noStoreJson({ error: "Call signal is too large." }, 400);
    }
    if (
      (kind === "OFFER" && (call.callerKey !== participant.ownKey || call.status !== "RINGING")) ||
      (kind === "ANSWER" && (call.calleeKey !== participant.ownKey || call.status !== "ACTIVE")) ||
      (kind === "ICE_CANDIDATE" && call.status !== "RINGING" && call.status !== "ACTIVE")
    ) {
      return noStoreJson({ error: "This call signal is not allowed." }, 409);
    }
    await createMongoSupportCallSignal({
      callId: call.id,
      senderKey: participant.ownKey,
      kind,
      payload: body.payload,
    });
    return noStoreJson({ success: true });
  }

  return noStoreJson({ error: "Unknown call action." }, 400);
}
