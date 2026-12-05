import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { getSignedInCustomer } from "@/lib/customer-support-auth";
import { getPrisma } from "@/lib/prisma";
import { findMongoSupportAttachment, findMongoSupportThread } from "@/lib/mongo-support";
import { createR2DownloadUrl, R2ConfigurationError } from "@/lib/r2-storage";
import { createMongoSupportAttachmentResponse } from "@/lib/support-chat-attachments";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in to your Customer account.", 401);
  const { attachmentId } = await context.params;
  const prisma = getPrisma();
  const attachment = await findMongoSupportAttachment(attachmentId);
  const thread = attachment ? await findMongoSupportThread(attachment.threadId) : null;
  if (
    !attachment ||
    !thread ||
    thread.customerId !== customer.id ||
    thread.channel !== "CUSTOMER"
  ) return jsonError("Attachment not found.", 404);

  let downloadUrl: string;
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
        actorName: customer.name,
        action: "CUSTOMER_SUPPORT_ATTACHMENT_DOWNLOADED",
        resourceType: "SupportAttachment",
        resourceId: attachment.id,
        details: { actorRole: "Customer", threadId: attachment.threadId },
        ...getAuditRequestMetadata(request),
      },
    });
    return mongoResponse;
  }
  try {
    downloadUrl = await createR2DownloadUrl(attachment.objectKey, attachment.fileName, disposition);
  } catch (error) {
    if (error instanceof R2ConfigurationError) {
      return jsonError("Support file storage is not configured.", 503);
    }
    throw error;
  }

  await prisma.adminAuditEvent.create({
    data: {
      actorName: customer.name,
      action: "CUSTOMER_SUPPORT_ATTACHMENT_DOWNLOADED",
      resourceType: "SupportAttachment",
      resourceId: attachment.id,
      details: { actorRole: "Customer", threadId: attachment.threadId },
      ...getAuditRequestMetadata(request),
    },
  });
  return NextResponse.redirect(downloadUrl, { headers: { "Cache-Control": "no-store" } });
}
