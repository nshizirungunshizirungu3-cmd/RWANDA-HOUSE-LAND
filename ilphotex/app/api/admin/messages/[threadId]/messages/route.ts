import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import {
  findMongoSupportThread,
  updateMongoSupportMessage,
} from "@/lib/mongo-support";
import { sendResendEmail } from "@/lib/resend-email";
import { saveSupportConversationMessage } from "@/lib/support-message-view";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ threadId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "messages.manage"))) {
    return jsonError("You do not have permission to reply to support.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This reply request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a reply message.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("message" in body) ||
    typeof body.message !== "string"
  ) {
    return jsonError("Enter a reply message.", 400);
  }
  const messageText = body.message.trim();
  if (!messageText || messageText.length > 5000) {
    return jsonError("Replies must be 1–5,000 characters.", 400);
  }

  const { threadId } = await context.params;
  const prisma = getPrisma();
  const thread = await findMongoSupportThread(threadId);
  if (!thread) return jsonError("Conversation not found.", 404);

  const saved = await saveSupportConversationMessage({
    threadId: thread.id,
    message: {
      authorType: "ADMIN",
      adminId: admin.id,
      body: messageText,
      emailStatus: "PENDING",
    },
    threadUpdate: { status: "IN_PROGRESS", assignedAdminId: admin.id },
  });
  await prisma.adminAuditEvent.create({
    data: {
      adminId: admin.id,
      actorName: admin.name,
      action: "SUPPORT_REPLY_SENT",
      resourceType: "SupportThread",
      resourceId: thread.id,
      details: { messageId: saved.id },
      ...getAuditRequestMetadata(request),
    },
  });

  const [customer, seller, agent] = await Promise.all([
    thread.customerId
      ? prisma.marketplaceUser.findUnique({ where: { id: thread.customerId }, select: { email: true } })
      : Promise.resolve(null),
    thread.sellerId
      ? prisma.marketplaceUser.findUnique({ where: { id: thread.sellerId }, select: { email: true } })
      : Promise.resolve(null),
    thread.agentId
      ? prisma.agent.findUnique({ where: { id: thread.agentId }, select: { email: true } })
      : Promise.resolve(null),
  ]);
  const recipient = thread.guestEmail ?? customer?.email ?? seller?.email ?? agent?.email;
  const emailPreference = await prisma.systemSetting.findUnique({
    where: { key: "email_notifications_enabled" },
    select: { value: true },
  });
  const emailDisabled = emailPreference?.value === "false";
  let delivery: { sent: boolean; error?: string } = {
    sent: false,
    ...(emailDisabled
      ? {}
      : {
          error: recipient
            ? "No support email recipient is available."
            : "This conversation has no email address.",
        }),
  };
  if (recipient && !emailDisabled) {
    try {
      delivery = await sendResendEmail({
        to: recipient,
        subject: `ILS support: ${thread.subject}`,
        text: messageText,
      });
    } catch {
      delivery = {
        sent: false,
        error: "Email delivery failed. The reply remains saved in the inbox.",
      };
    }
  }

  await updateMongoSupportMessage(saved.id, {
    emailStatus: emailDisabled
      ? "NOT_REQUIRED"
      : delivery.sent
        ? "SENT"
        : "FAILED",
    emailSentAt: delivery.sent ? new Date() : null,
    emailError: delivery.error ?? null,
  });

  return NextResponse.json(
    {
      success: true,
      emailStatus: emailDisabled
        ? "NOT_REQUIRED"
        : delivery.sent
          ? "SENT"
          : "FAILED",
      ...(delivery.error ? { warning: delivery.error } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
