import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  getMongoSupportPresence,
  updateMongoSupportPresence,
} from "@/lib/mongo-support";

function noStoreJson(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function getSupportPeerPresence(
  threadId: string,
  peerKey: string,
) {
  const presence = await getMongoSupportPresence(threadId, peerKey);
  const age = presence ? Date.now() - presence.lastSeenAt.getTime() : Infinity;
  const online = age < 25_000;
  return noStoreJson({
    online,
    typing: age < 8_000 && (presence?.isTyping ?? false),
    lastSeenAt: presence?.lastSeenAt.toISOString() ?? null,
    peerId: online ? presence?.peerId ?? null : null,
  });
}

export async function updateSupportPresence(
  request: NextRequest,
  threadId: string,
  participantKey: string,
) {
  if (!isSameOriginMutation(request)) {
    return noStoreJson({ error: "This presence update is not allowed." }, 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Invalid presence update." }, 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("isTyping" in body) ||
    typeof body.isTyping !== "boolean"
  ) {
    return noStoreJson({ error: "Invalid presence update." }, 400);
  }
  const update = body as { isTyping: boolean; peerId?: unknown };
  if (
    update.peerId !== undefined &&
    update.peerId !== null &&
    (typeof update.peerId !== "string" ||
      update.peerId.length > 100 ||
      !/^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,98}[A-Za-z0-9])?$/.test(update.peerId))
  ) {
    return noStoreJson({ error: "Invalid PeerJS identifier." }, 400);
  }
  const peerId = update.peerId === undefined ? undefined : update.peerId;
  await updateMongoSupportPresence(threadId, participantKey, {
    isTyping: update.isTyping,
    ...(typeof peerId === "string" || peerId === null ? { peerId } : {}),
  });
  return noStoreJson({ success: true });
}
