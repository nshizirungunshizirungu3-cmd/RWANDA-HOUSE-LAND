import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import {
  SupportChatAttachmentError,
  deleteSupportChatUploads,
  uploadSupportChatAttachments,
} from "@/lib/support-chat-attachments";
import {
  findWhatsAppThread,
  getWhatsAppAuthorFields,
  getWhatsAppIdentity,
} from "@/lib/whatsapp-chat";
import {
  getSupportConversationMessages,
  saveSupportConversationMessage,
} from "@/lib/support-message-view";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, { params }: Props) {
  const identity = await getWhatsAppIdentity();
  if (!identity) return jsonError("Sign in with an active account to use WhatsApp.", 401);
  const { threadId } = await params;
  const thread = await findWhatsAppThread(threadId, identity);
  if (!thread) return jsonError("Conversation not found.", 404);
  const { messages, threadAttachments } = await getSupportConversationMessages(threadId);
  return NextResponse.json(
    { status: thread.status, messages, threadAttachments },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest, { params }: Props) {
  const identity = await getWhatsAppIdentity();
  if (!identity) return jsonError("Sign in with an active account to use WhatsApp.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This message is not allowed.", 403);
  const { threadId } = await params;
  const thread = await findWhatsAppThread(threadId, identity);
  if (!thread) return jsonError("Conversation not found.", 404);
  if (thread.status === "RESOLVED") {
    return jsonError("This conversation is resolved. Reopen it from the inbox to continue.", 409);
  }

  let message = "";
  let files: File[] = [];
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError("Enter a message and try again.", 400);
    }
    if ([...formData.keys()].some((key) => key !== "message" && key !== "attachments")) {
      return jsonError("Invalid message fields.", 400);
    }
    const value = formData.get("message");
    message = typeof value === "string" ? value.trim() : "";
    const selectedFiles = formData.getAll("attachments");
    if (selectedFiles.some((value) => typeof value === "string" && value !== "")) {
      return jsonError("Choose valid photo or audio files.", 400);
    }
    files = selectedFiles.filter((value): value is File => value instanceof File && value.size > 0);
  } else {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Enter a message.", 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return jsonError("Enter a message.", 400);
    }
    message = "message" in body && typeof body.message === "string" ? body.message.trim() : "";
  }
  if (message.length > 5000 || (!message && !files.length)) {
    return jsonError("Enter a message of up to 5,000 characters or attach photo/audio.", 400);
  }
  let uploaded: Awaited<ReturnType<typeof uploadSupportChatAttachments>> = [];
  try {
    uploaded = await uploadSupportChatAttachments(
      files,
      `whatsapp-chat/${identity.role.toLowerCase()}/${identity.id}/${threadId}`,
    );
  } catch (error) {
    if (error instanceof SupportChatAttachmentError) return jsonError(error.message, error.status);
    throw error;
  }

  const prisma = getPrisma();
  let created: Awaited<ReturnType<typeof saveSupportConversationMessage>>;
  try {
    created = await saveSupportConversationMessage({
      threadId,
      message: { ...getWhatsAppAuthorFields(identity), body: message },
      uploaded,
      uploadedByAgentId: identity.role === "AGENT" ? identity.id : null,
      uploadedBySellerId: identity.role === "SELLER" ? identity.id : null,
      threadUpdate: {
        status: "IN_PROGRESS",
        ...(identity.role === "AGENT" &&
        (thread.channel === "CUSTOMER" || thread.channel === "SELLER")
          ? { agentId: identity.id }
          : {}),
      },
    });
  } catch (error) {
    await deleteSupportChatUploads(uploaded.map((attachment) => attachment.key));
    throw error;
  }
  await prisma.adminAuditEvent.create({
    data: {
      adminId: identity.role === "ADMIN" ? identity.id : null,
      actorName: identity.name,
      action: "WHATSAPP_MESSAGE_SENT",
      resourceType: "SupportThread",
      resourceId: threadId,
      details: { actorRole: identity.role, attachmentCount: uploaded.length, messageId: created.id },
      ...getAuditRequestMetadata(request),
    },
  });

  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
