import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { upsertMongoDirectSupportThread } from "@/lib/mongo-support";
import {
  createWhatsAppDirectKey,
  findConfiguredWhatsAppSupportContact,
  findWhatsAppContact,
  getWhatsAppIdentity,
  listWhatsAppConversations,
  type WhatsAppRole,
} from "@/lib/whatsapp-chat";

const roles: WhatsAppRole[] = ["ADMIN", "AGENT", "SELLER", "CUSTOMER"];

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const identity = await getWhatsAppIdentity();
  if (!identity) return jsonError("Sign in with an active account to use WhatsApp.", 401);
  const conversations = await listWhatsAppConversations(identity);
  return NextResponse.json({ conversations }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const identity = await getWhatsAppIdentity();
  if (!identity) return jsonError("Sign in with an active account to use WhatsApp.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This request is not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Choose a person to start a conversation.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return jsonError("Choose a valid person to start a conversation.", 400);
  }

  const isSupportChat =
    "supportOptionId" in body || "supportTopic" in body;
  let supportTopic = "";
  let contact: Awaited<ReturnType<typeof findWhatsAppContact>>;
  if (isSupportChat) {
    if (
      !("supportOptionId" in body) ||
      typeof body.supportOptionId !== "string" ||
      !/^[A-Z0-9-]{2,20}$/i.test(body.supportOptionId) ||
      !("supportTopic" in body) ||
      typeof body.supportTopic !== "string" ||
      body.supportTopic.trim().length < 2 ||
      body.supportTopic.trim().length > 80
    ) {
      return jsonError("Choose a valid configured Support topic.", 400);
    }
    supportTopic = body.supportTopic.trim();
    contact = await findConfiguredWhatsAppSupportContact(
      identity,
      body.supportOptionId.toUpperCase(),
      supportTopic,
    );
  } else {
    if (
      !("peerRole" in body) ||
      !("peerPublicId" in body) ||
      typeof body.peerRole !== "string" ||
      !roles.includes(body.peerRole as WhatsAppRole) ||
      typeof body.peerPublicId !== "string" ||
      !/^[A-Z0-9-]{2,20}$/i.test(body.peerPublicId)
    ) {
      return jsonError("Choose a valid person to start a conversation.", 400);
    }
    contact = await findWhatsAppContact(
      identity,
      body.peerRole as WhatsAppRole,
      body.peerPublicId.toUpperCase(),
    );
  }
  if (!contact) return jsonError("This person is not available in your contacts.", 404);

  const prisma = getPrisma();
  const sellerId =
    identity.role === "SELLER"
      ? identity.id
      : contact.role === "SELLER"
        ? contact.id
        : null;
  const agentId =
    identity.role === "AGENT"
      ? identity.id
      : contact.role === "AGENT"
        ? contact.id
        : null;
  const customerId =
    identity.role === "CUSTOMER"
      ? identity.id
      : contact.role === "CUSTOMER"
        ? contact.id
        : null;
  const adminId =
    identity.role === "ADMIN"
      ? identity.id
      : contact.role === "ADMIN"
        ? contact.id
        : null;
  const isSellerAgentPair = sellerId !== null && agentId !== null;
  const isAgentCustomerPair = agentId !== null && customerId !== null;
  const supportChannel = isSupportChat
    ? "DIRECT"
    : isSellerAgentPair
      ? "SELLER"
      : isAgentCustomerPair
        ? "CUSTOMER"
        : "DIRECT";

  const directKey = createWhatsAppDirectKey(identity, contact);
  const thread = await upsertMongoDirectSupportThread({
    directKey,
    create: {
      channel: supportChannel,
      status: "OPEN",
      subject: isSupportChat
        ? `Support · ${supportTopic} · ${identity.name}`
        : `WhatsApp · ${contact.name}`,
      guestName: null,
      guestEmail: null,
      guestPhone: null,
      guestAccessTokenHash: null,
      guestAccessExpiresAt: null,
      customerId,
      sellerId,
      agentId,
      listingId: null,
      assignedAdminId: adminId,
    },
    update: {
      status: "OPEN",
      ...(isSupportChat
        ? { subject: `Support · ${supportTopic} · ${identity.name}` }
        : {}),
    },
  });
  const threadId = thread.id;

  await prisma.adminAuditEvent.create({
    data: {
      actorName: identity.name,
      action: "WHATSAPP_CONVERSATION_OPENED",
      resourceType: "SupportThread",
      resourceId: threadId,
      details: {
        actorRole: identity.role,
        peerRole: contact.role,
        peerId: contact.id,
        ...(isSupportChat ? { supportTopic } : {}),
      },
      ...getAuditRequestMetadata(request),
    },
  });

  const conversations = await listWhatsAppConversations(identity);
  const conversation = conversations.find((item) => item.id === threadId);
  if (!conversation) return jsonError("The conversation could not be opened.", 500);
  return NextResponse.json({ conversation }, { headers: { "Cache-Control": "no-store" } });
}
