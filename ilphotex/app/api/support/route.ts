import { NextRequest, NextResponse } from "next/server";
import { getPublicAccountSession } from "@/lib/account-auth";
import { consumeHumanCheckChallenge } from "@/lib/human-check";
import { getPrisma } from "@/lib/prisma";
import { sendResendEmail } from "@/lib/resend-email";
import {
  createMongoSupportMessage,
  deleteMongoSupportThread,
  insertMongoSupportThread,
} from "@/lib/mongo-support";

type ContactBody = {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  listingId: string;
  challengeId: string;
  answer: string;
};

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter your contact details and message.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter your contact details and message.", 400);

  const values: ContactBody = {
    name: typeof body.name === "string" ? body.name.trim() : "",
    email: typeof body.email === "string" ? body.email.trim().toLowerCase() : "",
    phone: typeof body.phone === "string" ? body.phone.trim() : "",
    subject: typeof body.subject === "string" ? body.subject.trim() : "",
    message: typeof body.message === "string" ? body.message.trim() : "",
    listingId: typeof body.listingId === "string" ? body.listingId.trim() : "",
    challengeId: typeof body.challengeId === "string" ? body.challengeId : "",
    answer: typeof body.answer === "string" ? body.answer.trim() : "",
  };
  if (
    values.name.length < 2 ||
    values.name.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) ||
    values.phone.length > 32 ||
    values.subject.length < 3 ||
    values.subject.length > 160 ||
    values.message.length < 10 ||
    values.message.length > 5000 ||
    values.listingId.length > 40 ||
    !values.challengeId ||
    !values.answer
  ) {
    return jsonError("Check the required fields and try again.", 400);
  }
  if (!(await consumeHumanCheckChallenge(values.challengeId, values.answer))) {
    return jsonError("Verification failed. Load a new question and try again.", 400);
  }

  const prisma = getPrisma();
  const account = await getPublicAccountSession();
  const customerId = account?.type === "customer" ? account.id : null;
  let assignedAgentId: string | null = null;
  if (values.listingId) {
    const listing = await prisma.listing.findFirst({
      where: { id: values.listingId, status: "APPROVED" },
      select: { id: true, assignedAgentId: true },
    });
    if (!listing) return jsonError("This listing is not available.", 404);
    assignedAgentId = listing.assignedAgentId;
  }

  const thread = await insertMongoSupportThread({
    channel: customerId ? "CUSTOMER" : "GUEST",
    status: "OPEN",
    subject: values.subject,
    customerId,
    agentId: customerId ? assignedAgentId : null,
    guestName: customerId ? null : values.name,
    guestEmail: customerId ? null : values.email,
    guestPhone: customerId ? null : values.phone || null,
    listingId: values.listingId || null,
  });
  try {
    await createMongoSupportMessage({
      threadId: thread.id,
      authorType: customerId ? "CUSTOMER" : "GUEST",
      marketplaceUserId: customerId,
      guestName: customerId ? null : values.name,
      guestEmail: customerId ? null : values.email,
      body: values.message,
      adminId: null,
      agentId: null,
      emailStatus: "NOT_REQUIRED",
      emailError: null,
      emailSentAt: null,
    });
  } catch (error) {
    await deleteMongoSupportThread(thread.id);
    throw error;
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.customerInquiry.create({
      data: {
        customerId,
        listingId: values.listingId || null,
        assignedAgentId,
        guestName: customerId ? null : values.name,
        guestEmail: customerId ? null : values.email,
        guestPhone: customerId ? null : values.phone || null,
        message: values.message,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customerId ? account?.name ?? values.name : values.name,
        action: customerId ? "CUSTOMER_CONTACTED_ILS" : "PUBLIC_SUPPORT_RECEIVED",
        resourceType: customerId ? "customer" : "SupportThread",
        resourceId: customerId ?? thread.id,
        details: {
          hasListing: Boolean(values.listingId),
          ...(customerId ? { supportThreadId: thread.id } : {}),
        },
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
  });

  const [systemNotifications, notificationRecipient] = await Promise.all([
    prisma.systemSetting.findUnique({
      where: { key: "system_notifications_enabled" },
      select: { value: true },
    }),
    prisma.systemSetting.findUnique({
      where: { key: "notification_recipient" },
      select: { value: true },
    }),
  ]);
  if (
    systemNotifications?.value === "true" &&
    notificationRecipient?.value
  ) {
    let delivery: { sent: boolean; error?: string };
    try {
      delivery = await sendResendEmail({
        to: notificationRecipient.value,
        subject: "New ILS support inquiry",
        text: `A new support inquiry was received. Reference: ${thread.publicId}. Sign in to ILS and open Messages & Support to review it.`,
      });
    } catch {
      delivery = {
        sent: false,
        error: "Email service request failed.",
      };
    }
    if (!delivery.sent) {
      await prisma.adminAuditEvent.create({
        data: {
          actorName: "System",
          action: "SYSTEM_NOTIFICATION_DELIVERY_FAILED",
          resourceType: "SupportThread",
          resourceId: thread.id,
          details: {
            notificationType: "new_support_inquiry",
            error: delivery.error ?? "Email notification was not delivered.",
          },
        },
      });
    }
  }

  return NextResponse.json(
    { success: true, reference: thread.publicId },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
