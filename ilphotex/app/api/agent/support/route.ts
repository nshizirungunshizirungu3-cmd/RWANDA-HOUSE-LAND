import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  createMongoSupportAttachments,
  createMongoSupportMessage,
  deleteMongoSupportThread,
  insertMongoSupportThread,
} from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";
import {
  SupportChatAttachmentError,
  deleteSupportChatUploads,
  uploadPreparedSupportChatAttachments,
} from "@/lib/support-chat-attachments";

const maxAttachments = 5;
const maxFileSize = 4 * 1024 * 1024;
const maxTotalSize = 10 * 1024 * 1024;
const allowedTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

type PreparedAttachment = {
  key: string;
  fileName: string;
  mimeType: string;
  size: number;
  body: Uint8Array;
};

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function safeFileName(value: string) {
  return (
    value
      .replace(/[\\/\u0000-\u001f\u007f]/g, "_")
      .trim()
      .slice(0, 180) || "support-attachment"
  );
}

function matchesFileSignature(mimeType: string, bytes: Uint8Array) {
  if (mimeType === "application/pdf") {
    return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  }
  return false;
}

async function cleanupUploadedObjects(keys: string[]) {
  await deleteSupportChatUploads(keys);
}

export async function POST(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This support request is not allowed.", 403);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Enter a subject and describe the issue.", 400);
  }
  const subjectValue = formData.get("subject");
  const messageValue = formData.get("message");
  const subject = typeof subjectValue === "string" ? subjectValue.trim() : "";
  const message = typeof messageValue === "string" ? messageValue.trim() : "";
  if (
    subject.length < 3 ||
    subject.length > 160 ||
    message.length < 10 ||
    message.length > 5000
  ) {
    return jsonError(
      "Subject must be 3–160 characters and message 10–5,000 characters.",
      400,
    );
  }

  const selectedFiles = formData.getAll("attachments");
  if (selectedFiles.some((value) => typeof value === "string" && value !== "")) {
    return jsonError("Choose valid files to attach.", 400);
  }
  const files = selectedFiles.filter(
    (value): value is File => value instanceof File && value.size > 0,
  );
  if (files.length > maxAttachments) {
    return jsonError(`Attach no more than ${maxAttachments} files.`, 400);
  }

  const preparedAttachments: PreparedAttachment[] = [];
  let totalSize = 0;
  for (const file of files) {
    if (file.size > maxFileSize || !allowedTypes.has(file.type)) {
      return jsonError(
        "Each attachment must be a PDF, JPEG, PNG, or WebP file no larger than 4 MB.",
        400,
      );
    }
    totalSize += file.size;
    if (totalSize > maxTotalSize) {
      return jsonError("Attachments must total no more than 10 MB.", 400);
    }
    const body = new Uint8Array(await file.arrayBuffer());
    if (!matchesFileSignature(file.type, body)) {
      return jsonError("An attachment does not match its file type.", 400);
    }
    preparedAttachments.push({
      key: `agent-support/${agent.id}/${randomUUID()}`,
      fileName: safeFileName(file.name),
      mimeType: file.type,
      size: file.size,
      body,
    });
  }

  let uploaded: Awaited<ReturnType<typeof uploadPreparedSupportChatAttachments>>;
  try {
    uploaded = await uploadPreparedSupportChatAttachments(
      preparedAttachments,
      `agent-support/${agent.id}`,
    );
  } catch (error) {
    if (error instanceof SupportChatAttachmentError) return jsonError(error.message, error.status);
    throw error;
  }

  const prisma = getPrisma();
  let threadId: string | null = null;
  try {
    const thread = await insertMongoSupportThread({
      channel: "AGENT",
      status: "OPEN",
      agentId: agent.id,
      subject,
    });
    threadId = thread.id;
    await createMongoSupportMessage({
      threadId: thread.id,
      authorType: "AGENT",
      agentId: agent.id,
      body: message,
    });
    await createMongoSupportAttachments(uploaded.map((attachment) => ({
      threadId: thread.id,
      messageId: null,
      uploadedByAgentId: agent.id,
      uploadedBySellerId: null,
      objectKey: attachment.key,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
    })));
    await prisma.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_SUPPORT_TICKET_CREATED",
        resourceType: "SupportThread",
        resourceId: thread.id,
        details: { actorRole: "Agent", attachmentCount: uploaded.length },
        ...getAuditRequestMetadata(request),
      },
    });

    return NextResponse.json(
      { success: true, threadId: thread.id },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (threadId) await deleteMongoSupportThread(threadId);
    await cleanupUploadedObjects(uploaded.map((attachment) => attachment.key));
    throw error;
  }
}
