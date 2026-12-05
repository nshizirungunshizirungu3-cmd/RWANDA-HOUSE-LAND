import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import {
  SupportChatAttachmentError,
  deleteSupportChatUploads,
  uploadSupportChatAttachments,
} from "@/lib/support-chat-attachments";
import { findAgentSupportThread, hasActiveSellerAgent } from "@/lib/support-chat-access";
import {
  getSupportConversationMessages,
  saveSupportConversationMessage,
} from "@/lib/support-message-view";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, { params }: Props) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  const { threadId } = await params;
  const thread = await findAgentSupportThread(threadId, agent.id);
  if (!thread) return jsonError("Conversation not found.", 404);
  const { messages, threadAttachments } = await getSupportConversationMessages(threadId);
  return NextResponse.json(
    { status: thread.status, messages, threadAttachments },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest, { params }: Props) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This reply request is not allowed.", 403);
  }
  const { threadId } = await params;
  const thread = await findAgentSupportThread(threadId, agent.id);
  if (!thread) return jsonError("Conversation not found.", 404);
  if (thread.channel === "SELLER" &&
    (!thread.sellerId || !(await hasActiveSellerAgent(thread.sellerId, agent.id)))) {
    return jsonError("This Seller is not currently assigned to you.", 409);
  }
  if (
    thread.channel === "CUSTOMER" &&
    (thread.agentId ?? thread.listing?.assignedAgentId) !== agent.id
  ) {
    return jsonError("This Customer conversation is not currently assigned to you.", 409);
  }
  if ((thread.channel === "SELLER" || thread.channel === "CUSTOMER") && thread.status === "RESOLVED") {
    return jsonError("This conversation is resolved and cannot receive new messages.", 409);
  }

  let message = "";
  let files: File[] = [];
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError("Enter a reply and try again.", 400);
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
      return jsonError("Enter a reply message.", 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return jsonError("Enter a reply message.", 400);
    }
    message = "message" in body && typeof body.message === "string" ? body.message.trim() : "";
  }
  if (message.length > 5000 || (!message && !files.length)) {
    return jsonError("Enter a message of up to 5,000 characters or attach a photo/audio file.", 400);
  }

  let uploaded: Awaited<ReturnType<typeof uploadSupportChatAttachments>> = [];
  try {
    uploaded = await uploadSupportChatAttachments(files, `agent-chat/${agent.id}/${threadId}`);
  } catch (error) {
    if (error instanceof SupportChatAttachmentError) return jsonError(error.message, error.status);
    throw error;
  }

  const prisma = getPrisma();
  let created: Awaited<ReturnType<typeof saveSupportConversationMessage>>;
  try {
    created = await saveSupportConversationMessage({
      threadId,
      message: {
        authorType: "AGENT",
        agentId: agent.id,
        body: message,
      },
      uploaded,
      uploadedByAgentId: agent.id,
      threadUpdate: { status: "IN_PROGRESS", agentId: agent.id },
    });
  } catch (error) {
    await deleteSupportChatUploads(uploaded.map((attachment) => attachment.key));
    throw error;
  }
  await prisma.adminAuditEvent.create({
    data: {
      actorName: agent.name,
      action: "AGENT_SUPPORT_REPLY_SENT",
      resourceType: "SupportThread",
      resourceId: thread.id,
      details: { actorRole: "Agent", attachmentCount: uploaded.length, messageId: created.id },
      ...getAuditRequestMetadata(request),
    },
  });

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
