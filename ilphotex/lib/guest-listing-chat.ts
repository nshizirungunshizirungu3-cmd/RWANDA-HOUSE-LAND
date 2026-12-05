import { hashSessionToken } from "@/lib/admin-auth";
import { findMongoSupportThread } from "@/lib/mongo-support";

export const GUEST_LISTING_CHAT_COOKIE = "ils_guest_listing_chat";
export const GUEST_LISTING_CHAT_TTL_SECONDS = 60 * 60 * 24 * 30;

export async function findGuestListingChat(threadId: string, token: string | undefined) {
  if (!token || !/^[\da-f]{64}$/i.test(token)) return null;
  const thread = await findMongoSupportThread(threadId);
  if (
    !thread ||
    thread.channel !== "GUEST" ||
    thread.guestAccessTokenHash !== hashSessionToken(token) ||
    !thread.guestAccessExpiresAt ||
    thread.guestAccessExpiresAt <= new Date()
  ) {
    return null;
  }
  return {
    id: thread.id,
    publicId: thread.publicId,
    channel: thread.channel,
    status: thread.status,
    subject: thread.subject,
    listingId: thread.listingId,
    agentId: thread.agentId,
    createdAt: thread.createdAt,
  };
}
