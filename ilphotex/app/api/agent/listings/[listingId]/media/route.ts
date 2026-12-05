import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import {
  isSameOriginMutation,
  isSupportedListingMedia,
  listingMediaLimit,
  MAX_LISTING_DOCUMENTS,
  MAX_LISTING_MEDIA_BYTES,
  MAX_LISTING_PHOTOS,
  MAX_LISTING_DOCUMENT_BYTES,
  safeListingFileName,
} from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import type { ListingDocumentType, ListingMediaKind } from "@/generated/prisma/client";

const maxRequestBytes = MAX_LISTING_DOCUMENT_BYTES + 64 * 1024;
const documentTypes = [
  "PROPERTY_OWNERSHIP",
  "LAND_TITLE",
  "OCCUPANCY_PERMIT",
  "VEHICLE_REGISTRATION",
  "OTHER",
] as const satisfies readonly ListingDocumentType[];

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This listing upload is not allowed.", 403);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return jsonError("A valid upload size is required.", 411);
  }
  if (contentLength > maxRequestBytes) {
    return jsonError("The upload is too large.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Choose a valid file to upload.", 400);
  }
  const kindValue = formData.get("kind");
  const file = formData.get("file");
  const documentTypeValue = formData.get("documentType");
  if (
    formData.getAll("kind").length !== 1 ||
    formData.getAll("file").length !== 1 ||
    (kindValue !== "PHOTO" && kindValue !== "DOCUMENT") ||
    !(file instanceof File)
  ) {
    return jsonError("Choose one photo or PDF document.", 400);
  }
  const documentType =
    kindValue === "DOCUMENT" &&
    documentTypes.some((item) => item === documentTypeValue)
      ? (documentTypeValue as ListingDocumentType)
      : null;
  if (
    (kindValue === "DOCUMENT" && !documentType) ||
    (kindValue === "PHOTO" && documentTypeValue)
  ) {
    return jsonError("Choose a document type for PDF files only.", 400);
  }
  const kind: ListingMediaKind = kindValue;
  const fileLimit = listingMediaLimit(kind);
  if (!file.size || file.size > fileLimit) {
    return jsonError(
      kind === "PHOTO"
        ? "Photos must be smaller than 5 MB."
        : "PDF documents must be smaller than 10 MB.",
      413,
    );
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isSupportedListingMedia(kind, file.type, bytes)) {
    return jsonError(
      kind === "PHOTO"
        ? "Upload a valid JPEG, PNG, or WebP photo."
        : "Upload a valid PDF document.",
      415,
    );
  }

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const activeSellerAssignments = await prisma.sellerAgentAssignment.findMany({
    where: { agentId: agent.id, status: "ACTIVE" },
    select: { sellerId: true },
  });
  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const listing = await transaction.listing.findFirst({
          where: {
            id: listingId,
            status: { in: ["PENDING", "REJECTED"] },
            OR: [
              { assignedAgentId: agent.id },
              {
                sellerId: {
                  in: activeSellerAssignments.map((item) => item.sellerId),
                },
              },
            ],
          },
          select: { id: true },
        });
        if (!listing) {
          return {
            ok: false as const,
            error: "This listing is not available for Agent edits.",
            status: 404,
          };
        }

        const mediaWhere = { listingId, kind };
        const [count, total] = await Promise.all([
          transaction.listingMedia.count({ where: mediaWhere }),
          transaction.listingMedia.aggregate({
            where: { listingId },
            _sum: { size: true },
          }),
        ]);
        const kindLimit =
          kind === "PHOTO" ? MAX_LISTING_PHOTOS : MAX_LISTING_DOCUMENTS;
        if (count >= kindLimit) {
          return {
            ok: false as const,
            error:
              kind === "PHOTO"
                ? "This listing already has the maximum number of uploaded photos."
                : "This listing already has the maximum number of documents.",
            status: 409,
          };
        }
        if ((total._sum.size ?? 0) + bytes.length > MAX_LISTING_MEDIA_BYTES) {
          return {
            ok: false as const,
            error: "This listing has reached its 40 MB media storage limit.",
            status: 409,
          };
        }

        const media = await transaction.listingMedia.create({
          data: {
            listingId,
            kind,
            documentType,
            fileName: safeListingFileName(file.name, file.type),
            mimeType: file.type,
            size: bytes.length,
            content: bytes,
            uploadedByAgentId: agent.id,
          },
          select: { id: true, kind: true, fileName: true, documentType: true },
        });
        await transaction.adminAuditEvent.create({
          data: {
            actorName: agent.name,
            action: "AGENT_LISTING_MEDIA_UPLOADED",
            resourceType: "Listing",
            resourceId: listingId,
            details: {
              actorRole: "Agent",
              mediaId: media.id,
              kind,
              documentType: media.documentType,
            },
            ...getAuditRequestMetadata(request),
          },
        });
        return { ok: true as const, media };
      },
      { isolationLevel: "Serializable" },
    );
    if (!result.ok) return jsonError(result.error, result.status);
    return NextResponse.json(
      { media: result.media },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return jsonError("The listing changed. Refresh and try again.", 409);
    }
    throw error;
  }
}
