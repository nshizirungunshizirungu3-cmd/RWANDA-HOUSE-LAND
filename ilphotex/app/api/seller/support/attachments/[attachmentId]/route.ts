import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { findMongoSupportAttachment, findMongoSupportThread } from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";
import {
  createR2DownloadUrl,
  R2ConfigurationError,
} from "@/lib/r2-storage";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import { createMongoSupportAttachmentResponse } from "@/lib/support-chat-attachments";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const seller = await getApprovedSellerAccount();
  if (!seller) {
    return jsonError("Sign in with an approved Seller account.", 401);
  }

  const { attachmentId } = await context.params;
  const prisma = getPrisma();
  const attachment = await findMongoSupportAttachment(attachmentId);
  const thread = attachment ? await findMongoSupportThread(attachment.threadId) : null;
  if (
    !attachment ||
    !thread ||
    thread.sellerId !== seller.id ||
    thread.channel !== "SELLER"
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
        actorName: seller.name,
        action: "SELLER_SUPPORT_ATTACHMENT_DOWNLOADED",
        resourceType: "SupportAttachment",
        resourceId: attachment.id,
        details: { actorRole: "Seller" },
        ...getAuditRequestMetadata(request),
      },
    });
    return mongoResponse;
  }
  try {
    downloadUrl = await createR2DownloadUrl(
      attachment.objectKey,
      attachment.fileName,
      disposition,
    );
  } catch (error) {
    if (error instanceof R2ConfigurationError) {
      return jsonError("Support file storage is not configured.", 503);
    }
    throw error;
  }

  await prisma.adminAuditEvent.create({
    data: {
      actorName: seller.name,
      action: "SELLER_SUPPORT_ATTACHMENT_DOWNLOADED",
      resourceType: "SupportAttachment",
      resourceId: attachment.id,
      details: { actorRole: "Seller" },
      ...getAuditRequestMetadata(request),
    },
  });
  return NextResponse.redirect(downloadUrl, {
    headers: { "Cache-Control": "no-store" },
  });
}
