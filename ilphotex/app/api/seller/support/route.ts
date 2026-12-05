import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import {
  createMongoSupportAttachments,
  createMongoSupportMessage,
  deleteMongoSupportThread,
  insertMongoSupportThread,
} from "@/lib/mongo-support";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import {
  SupportChatAttachmentError,
  deleteSupportChatUploads,
  uploadPreparedSupportChatAttachments,
} from "@/lib/support-chat-attachments";

const categories = new Set(["PRODUCT", "PAYMENT", "ACCOUNT", "OTHER"]);
const maxAttachments = 5;
const maxFileSize = 4 * 1024 * 1024;
const maxTotalSize = 10 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

type PreparedAttachment = {
  key: string;
  fileName: string;
  mimeType: string;
  size: number;
  body: Uint8Array;
};

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function safeFileName(value: string) {
  return value.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim().slice(0, 180) || "support-attachment";
}

function matchesFileSignature(mimeType: string, bytes: Uint8Array) {
  if (mimeType === "application/pdf") return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  if (mimeType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (mimeType === "image/webp") {
    return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

async function cleanupUploadedObjects(keys: string[]) {
  await deleteSupportChatUploads(keys);
}

export async function POST(request: NextRequest) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This support request is not allowed.", 403);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Enter the support request details and try again.", 400);
  }
  const subject = formData.get("subject");
  const category = formData.get("category");
  const message = formData.get("message");
  const listingId = formData.get("listingId");
  if (
    [...formData.keys()].some((key) => !["subject", "category", "message", "listingId", "attachments"].includes(key)) ||
    typeof subject !== "string" ||
    subject.trim().length < 5 ||
    subject.trim().length > 150 ||
    typeof category !== "string" ||
    !categories.has(category) ||
    typeof message !== "string" ||
    message.trim().length < 10 ||
    message.trim().length > 4000 ||
    (listingId !== null && typeof listingId !== "string")
  ) {
    return jsonError("Check the required support request details.", 400);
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
      key: `seller-support/${seller.id}/${randomUUID()}`,
      fileName: safeFileName(file.name),
      mimeType: file.type,
      size: file.size,
      body,
    });
  }

  const prisma = getPrisma();
  const selectedListingId = typeof listingId === "string" && listingId ? listingId : null;
  if (selectedListingId) {
    const listing = await prisma.listing.findFirst({
      where: { id: selectedListingId, sellerId: seller.id },
      select: { id: true },
    });
    if (!listing) return jsonError("Choose one of your own products.", 403);
  }
  const assignment = await prisma.sellerAgentAssignment.findFirst({
    where: { sellerId: seller.id, status: "ACTIVE" },
    orderBy: { assignedAt: "desc" },
    select: { agentId: true },
  });
  let uploaded: Awaited<ReturnType<typeof uploadPreparedSupportChatAttachments>>;
  try {
    uploaded = await uploadPreparedSupportChatAttachments(
      preparedAttachments,
      `seller-support/${seller.id}`,
    );
  } catch (error) {
    if (error instanceof SupportChatAttachmentError) return jsonError(error.message, error.status);
    throw error;
  }

  let threadId: string | null = null;
  try {
    const thread = await insertMongoSupportThread({
      channel: "SELLER",
      status: "OPEN",
      sellerId: seller.id,
      agentId: assignment?.agentId ?? null,
      listingId: selectedListingId,
      subject: `${category} · ${subject.trim()}`,
    });
    threadId = thread.id;
    await createMongoSupportMessage({
      threadId: thread.id,
      authorType: "SELLER",
      marketplaceUserId: seller.id,
      body: message.trim(),
    });
    await createMongoSupportAttachments(uploaded.map((attachment) => ({
      threadId: thread.id,
      messageId: null,
      uploadedByAgentId: null,
      uploadedBySellerId: seller.id,
      objectKey: attachment.key,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
    })));
    await prisma.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_SUPPORT_REQUEST_CREATED",
        resourceType: "SupportThread",
        resourceId: thread.id,
        details: {
          actorRole: "Seller",
          category,
          listingId: selectedListingId,
          attachmentCount: uploaded.length,
        },
        ...getAuditRequestMetadata(request),
      },
    });

    return NextResponse.json(
      { success: true, reference: thread.publicId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (threadId) await deleteMongoSupportThread(threadId);
    await cleanupUploadedObjects(uploaded.map((attachment) => attachment.key));
    throw error;
  }
}
