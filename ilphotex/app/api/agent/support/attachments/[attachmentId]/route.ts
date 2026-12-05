import { NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { findMongoSupportAttachment } from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";
import {
  createR2DownloadUrl,
  R2ConfigurationError,
} from "@/lib/r2-storage";
import { findAgentSupportThread } from "@/lib/support-chat-access";
import { createMongoSupportAttachmentResponse } from "@/lib/support-chat-attachments";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const agent = await getApprovedAgentAccount();
  if (!agent) {
    return NextResponse.json(
      { error: "Sign in with an approved Agent account." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const { attachmentId } = await context.params;
  const prisma = getPrisma();
  const attachment = await findMongoSupportAttachment(attachmentId);
  if (!attachment) {
    return NextResponse.json(
      { error: "Attachment not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!(await findAgentSupportThread(attachment.threadId, agent.id))) {
    return NextResponse.json(
      { error: "Attachment not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  let downloadUrl: string;
  const disposition = new URL(_request.url).searchParams.get("inline") === "1" ? "inline" : "attachment";
  const mongoResponse = await createMongoSupportAttachmentResponse(
    attachment.objectKey,
    attachment.fileName,
    disposition,
  );
  if (attachment.objectKey.startsWith("mongo:") && !mongoResponse) {
    return NextResponse.json(
      { error: "Attachment not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (mongoResponse) {
    await prisma.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_SUPPORT_ATTACHMENT_DOWNLOADED",
        resourceType: "SupportAttachment",
        resourceId: attachment.id,
        details: { actorRole: "Agent" },
        ...getAuditRequestMetadata(_request),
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
      return NextResponse.json(
        { error: "Support file storage is not configured." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }

  await prisma.adminAuditEvent.create({
    data: {
      actorName: agent.name,
      action: "AGENT_SUPPORT_ATTACHMENT_DOWNLOADED",
      resourceType: "SupportAttachment",
      resourceId: attachment.id,
      details: { actorRole: "Agent" },
      ...getAuditRequestMetadata(_request),
    },
  });
  return NextResponse.redirect(downloadUrl, {
    headers: { "Cache-Control": "no-store" },
  });
}
