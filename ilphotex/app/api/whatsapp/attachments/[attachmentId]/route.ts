import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { getPrisma } from "@/lib/prisma";
import { findMongoSupportAttachment } from "@/lib/mongo-support";
import { createR2DownloadUrl, R2ConfigurationError } from "@/lib/r2-storage";
import { findWhatsAppThread, getWhatsAppIdentity } from "@/lib/whatsapp-chat";
import { createMongoSupportAttachmentResponse } from "@/lib/support-chat-attachments";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const identity = await getWhatsAppIdentity();
  if (!identity) return jsonError("Sign in with an active account to use WhatsApp.", 401);
  const { attachmentId } = await context.params;
  const prisma = getPrisma();
  const attachment = await findMongoSupportAttachment(attachmentId);
  if (!attachment || !(await findWhatsAppThread(attachment.threadId, identity))) {
    return jsonError("Attachment not found.", 404);
  }

  const disposition = request.nextUrl.searchParams.get("inline") === "1" ? "inline" : "attachment";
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
        adminId: identity.role === "ADMIN" ? identity.id : null,
        actorName: identity.name,
        action: "WHATSAPP_ATTACHMENT_DOWNLOADED",
        resourceType: "SupportAttachment",
        resourceId: attachment.id,
        details: { actorRole: identity.role },
        ...getAuditRequestMetadata(request),
      },
    });
    return mongoResponse;
  }
  let downloadUrl: string;
  try {
    downloadUrl = await createR2DownloadUrl(attachment.objectKey, attachment.fileName, disposition);
  } catch (error) {
    if (error instanceof R2ConfigurationError) {
      return jsonError("Chat file storage is not configured.", 503);
    }
    throw error;
  }
  await prisma.adminAuditEvent.create({
    data: {
      adminId: identity.role === "ADMIN" ? identity.id : null,
      actorName: identity.name,
      action: "WHATSAPP_ATTACHMENT_DOWNLOADED",
      resourceType: "SupportAttachment",
      resourceId: attachment.id,
      details: { actorRole: identity.role },
      ...getAuditRequestMetadata(request),
    },
  });
  return NextResponse.redirect(downloadUrl, { headers: { "Cache-Control": "no-store" } });
}
