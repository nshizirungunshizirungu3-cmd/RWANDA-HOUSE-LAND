import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import {
  findGuestListingChat,
  GUEST_LISTING_CHAT_COOKIE,
} from "@/lib/guest-listing-chat";
import { getPrisma } from "@/lib/prisma";
import { findMongoSupportAttachment } from "@/lib/mongo-support";
import { createR2DownloadUrl, R2ConfigurationError } from "@/lib/r2-storage";
import { createMongoSupportAttachmentResponse } from "@/lib/support-chat-attachments";

type Props = {
  params: Promise<{ threadId: string; attachmentId: string }>;
};

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest, { params }: Props) {
  const { threadId, attachmentId } = await params;
  const token = request.cookies.get(GUEST_LISTING_CHAT_COOKIE)?.value;
  const thread = await findGuestListingChat(threadId, token);
  if (!thread) return jsonError("Attachment not found.", 404);

  const prisma = getPrisma();
  const attachment = await findMongoSupportAttachment(attachmentId);
  if (!attachment || attachment.threadId !== threadId) return jsonError("Attachment not found.", 404);

  const disposition =
    request.nextUrl.searchParams.get("inline") === "1" ? "inline" : "attachment";
  const mongoResponse = await createMongoSupportAttachmentResponse(
    attachment.objectKey,
    attachment.fileName,
    disposition,
  );
  if (attachment.objectKey.startsWith("mongo:") && !mongoResponse) {
    return jsonError("Attachment not found.", 404);
  }
  if (mongoResponse) {
    await prisma.adminAuditEvent.create({
      data: {
        actorName: "Website visitor",
        action: "GUEST_LISTING_CHAT_ATTACHMENT_DOWNLOADED",
        resourceType: "SupportAttachment",
        resourceId: attachment.id,
        details: { threadId },
        ...getAuditRequestMetadata(request),
      },
    });
    return mongoResponse;
  }

  let downloadUrl: string;
  try {
    downloadUrl = await createR2DownloadUrl(
      attachment.objectKey,
      attachment.fileName,
      disposition,
    );
  } catch (error) {
    if (error instanceof R2ConfigurationError) {
      return jsonError("Chat file storage is not configured.", 503);
    }
    throw error;
  }
  await prisma.adminAuditEvent.create({
    data: {
      actorName: "Website visitor",
      action: "GUEST_LISTING_CHAT_ATTACHMENT_DOWNLOADED",
      resourceType: "SupportAttachment",
      resourceId: attachment.id,
      details: { threadId },
      ...getAuditRequestMetadata(request),
    },
  });
  return NextResponse.redirect(downloadUrl, { headers: { "Cache-Control": "no-store" } });
}
