import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import {
  SupportChatAttachmentError,
  deleteSupportChatUploads,
  uploadSupportChatAttachments,
} from "@/lib/support-chat-attachments";
import {
  GUEST_LISTING_CHAT_COOKIE,
  GUEST_LISTING_CHAT_TTL_SECONDS,
  findGuestListingChat,
} from "@/lib/guest-listing-chat";
import { getPrisma } from "@/lib/prisma";
import {
  getSupportConversationMessages,
  saveSupportConversationMessage,
} from "@/lib/support-message-view";

type Props = { params: Promise<{ threadId: string }> };

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: NextRequest, { params }: Props) {
  const { threadId } = await params;
  const token = request.cookies.get(GUEST_LISTING_CHAT_COOKIE)?.value;
  const thread = await findGuestListingChat(threadId, token);
  if (!thread) return jsonError("This chat is no longer available.", 404);

  const { messages, threadAttachments } = await getSupportConversationMessages(threadId);
  return NextResponse.json(
    { status: thread.status, messages, threadAttachments },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest, { params }: Props) {
  if (!isSameOriginMutation(request)) {
    return jsonError("This chat message is not allowed.", 403);
  }
  const { threadId } = await params;
  const token = request.cookies.get(GUEST_LISTING_CHAT_COOKIE)?.value;
  const thread = await findGuestListingChat(threadId, token);
  if (!thread) return jsonError("This chat is no longer available.", 404);
  if (thread.status === "RESOLVED") {
    return jsonError("This conversation has been closed.", 409);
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
      return jsonError("Enter a message and try again.", 400);
    }
    message =
      typeof body === "object" &&
      body !== null &&
      !Array.isArray(body) &&
      "message" in body &&
      typeof body.message === "string"
        ? body.message.trim()
        : "";
  }
  if (message.length > 5000 || (!message && !files.length)) {
    return jsonError("Enter a message of up to 5,000 characters or attach photo/audio.", 400);
  }

  const prisma = getPrisma();
  let uploaded: Awaited<ReturnType<typeof uploadSupportChatAttachments>> = [];
  try {
    uploaded = await uploadSupportChatAttachments(
      files,
      `whatsapp-chat/guest/${threadId}`,
    );
  } catch (error) {
    if (error instanceof SupportChatAttachmentError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }

  let created: Awaited<ReturnType<typeof saveSupportConversationMessage>>;
  try {
    created = await saveSupportConversationMessage({
      threadId,
      message: {
        authorType: "GUEST",
        guestName: "Website visitor",
        body: message,
      },
      uploaded,
      threadUpdate: {
        status: "IN_PROGRESS",
        guestAccessExpiresAt: new Date(
          Date.now() + GUEST_LISTING_CHAT_TTL_SECONDS * 1000,
        ),
      },
    });
  } catch (error) {
    await deleteSupportChatUploads(uploaded.map((attachment) => attachment.key));
    throw error;
  }
  await prisma.adminAuditEvent.create({
    data: {
      actorName: "Website visitor",
      action: "GUEST_LISTING_CHAT_MESSAGE_SENT",
      resourceType: "SupportThread",
      resourceId: threadId,
      details: { listingId: thread.listingId, attachmentCount: uploaded.length, messageId: created.id },
      ...getAuditRequestMetadata(request),
    },
  });

  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (token && /^[\da-f]{64}$/i.test(token)) {
    response.cookies.set(GUEST_LISTING_CHAT_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: GUEST_LISTING_CHAT_TTL_SECONDS,
    });
  }
  return response;
}
