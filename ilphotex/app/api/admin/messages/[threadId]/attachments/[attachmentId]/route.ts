import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { createR2DownloadUrl, R2ConfigurationError } from "@/lib/r2-storage";
import { findMongoSupportAttachment } from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";
import { createMongoSupportAttachmentResponse } from "@/lib/support-chat-attachments";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ threadId: string; attachmentId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "messages.manage"))) {
    return jsonError("You do not have permission to access support files.", 403);
  }

  const { threadId, attachmentId } = await context.params;
  const prisma = getPrisma();
  const attachment = await findMongoSupportAttachment(attachmentId);
  if (!attachment || attachment.threadId !== threadId) return jsonError("Attachment not found.", 404);

  const mongoResponse = await createMongoSupportAttachmentResponse(
    attachment.objectKey,
    attachment.fileName,
  );
  if (attachment.objectKey.startsWith("mongo:") && !mongoResponse) {
    return jsonError("Attachment not found.", 404);
  }
  if (mongoResponse) {
    await prisma.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "ADMIN_SUPPORT_ATTACHMENT_DOWNLOADED",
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
    );
  } catch (error) {
    if (error instanceof R2ConfigurationError) {
      return jsonError("Support file storage is not configured.", 503);
    }
    throw error;
  }

  await prisma.adminAuditEvent.create({
    data: {
      adminId: admin.id,
      actorName: admin.name,
      action: "ADMIN_SUPPORT_ATTACHMENT_DOWNLOADED",
      resourceType: "SupportAttachment",
      resourceId: attachment.id,
      details: { threadId },
      ...getAuditRequestMetadata(request),
    },
  });
  return NextResponse.redirect(downloadUrl, {
    headers: { "Cache-Control": "no-store" },
  });
}
