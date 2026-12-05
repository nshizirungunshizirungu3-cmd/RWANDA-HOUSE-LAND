import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, hashSessionToken } from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";
import {
  createMongoSupportMessage,
  deleteMongoSupportThread,
  findMongoSupportThreads,
  insertMongoSupportThread,
  updateMongoSupportThread,
} from "@/lib/mongo-support";
import {
  GUEST_LISTING_CHAT_COOKIE,
  GUEST_LISTING_CHAT_TTL_SECONDS,
} from "@/lib/guest-listing-chat";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return jsonError("This chat request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter your phone number to start the chat.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("listingId" in body) ||
    typeof body.listingId !== "string" ||
    !("phone" in body) ||
    typeof body.phone !== "string"
  ) {
    return jsonError("Enter a valid phone number to start the chat.", 400);
  }

  const listingId = body.listingId.trim();
  const phone = normalizePhone(body.phone);
  if (!listingId || listingId.length > 40 || !phone) {
    return jsonError("Enter a valid phone number to start the chat.", 400);
  }

  const prisma = getPrisma();
  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      status: "APPROVED",
      assignedAgent: { is: { status: "APPROVED", isActive: true } },
    },
    select: {
      id: true,
      title: true,
      assignedAgent: { select: { id: true, name: true } },
    },
  });
  const assignedAgent = listing?.assignedAgent;
  if (!listing || !assignedAgent) {
    return jsonError(
      "This listing does not currently have an active agent. Please contact ILS.",
      409,
    );
  }

  const storedToken = request.cookies.get(GUEST_LISTING_CHAT_COOKIE)?.value;
  const token =
    storedToken && /^[\da-f]{64}$/i.test(storedToken)
      ? storedToken
      : createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + GUEST_LISTING_CHAT_TTL_SECONDS * 1000);
  const [existing] = await findMongoSupportThreads({
      channel: "GUEST",
      guestAccessTokenHash: tokenHash,
      guestAccessExpiresAt: { $gt: new Date() },
      listingId: listing.id,
      agentId: assignedAgent.id,
      status: { $in: ["OPEN", "IN_PROGRESS"] },
  }, { limit: 1 });

  let threadId = existing?.id;
  if (existing) {
    await updateMongoSupportThread(existing.id, {
      guestPhone: phone,
      guestAccessExpiresAt: expiresAt,
    });
  } else {
    const thread = await insertMongoSupportThread({
      channel: "GUEST",
      status: "OPEN",
      subject: `Listing inquiry · ${listing.title}`,
      guestName: "Website visitor",
      guestPhone: phone,
      guestAccessTokenHash: tokenHash,
      guestAccessExpiresAt: expiresAt,
      agentId: assignedAgent.id,
      listingId: listing.id,
    });
    try {
      await createMongoSupportMessage({
        threadId: thread.id,
        authorType: "GUEST",
        guestName: "Website visitor",
        body: `Nimero ya telefoni ni: ${phone}`,
        emailStatus: "NOT_REQUIRED",
      });
      await prisma.$transaction(async (transaction) => {
      await transaction.customerInquiry.create({
        data: {
          listingId: listing.id,
          assignedAgentId: assignedAgent.id,
          guestName: "Website visitor",
          guestPhone: phone,
          message: `Started a chat about ${listing.title}.`,
        },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: "Website visitor",
          action: "GUEST_LISTING_CHAT_STARTED",
          resourceType: "SupportThread",
          resourceId: thread.id,
          details: { listingId: listing.id, agentId: assignedAgent.id },
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
          userAgent: request.headers.get("user-agent"),
        },
      });
      });
    } catch (error) {
      await deleteMongoSupportThread(thread.id);
      throw error;
    }
    threadId = thread.id;
  }

  const response = NextResponse.json(
    {
      threadId,
      agentName: assignedAgent.name,
      listingTitle: listing.title,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(GUEST_LISTING_CHAT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_LISTING_CHAT_TTL_SECONDS,
  });
  return response;
}
