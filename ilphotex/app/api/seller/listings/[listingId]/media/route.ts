import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import {
  isSameOriginMutation,
  isSupportedListingMedia,
  listingMediaLimit,
  MAX_LISTING_DOCUMENTS,
  MAX_LISTING_MEDIA_BYTES,
  safeListingFileName,
} from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";

const requestLimit = MAX_LISTING_MEDIA_BYTES + 64 * 1024;
const maxSellerListingPhotos = 8;
const documentTypes = new Set(["PROPERTY_OWNERSHIP", "LAND_TITLE", "OCCUPANCY_PERMIT", "VEHICLE_REGISTRATION", "OTHER"]);

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This media upload is not allowed.", 403);

  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return jsonError("A valid upload size is required.", 411);
  }
  if (contentLength > requestLimit) return jsonError("The upload is too large.", 413);

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, sellerId: seller.id, status: { in: ["PENDING", "REJECTED"] } },
    select: { id: true, category: true },
  });
  if (!listing) return jsonError("This product is not available for uploads.", 404);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Choose valid files to upload.", 400);
  }
  const kind = formData.get("kind");
  const rawDocumentType = formData.get("documentType");
  const fileEntries = formData.getAll("file");
  if (
    [...formData.keys()].some((key) => !["kind", "documentType", "file"].includes(key)) ||
    fileEntries.length < 1 ||
    fileEntries.length > maxSellerListingPhotos + MAX_LISTING_DOCUMENTS ||
    fileEntries.some((entry) => !(entry instanceof File) || entry.size < 1) ||
    (kind !== "PHOTO" && kind !== "DOCUMENT")
  ) {
    return jsonError("Choose valid listing files to upload.", 400);
  }
  const documentType =
    typeof rawDocumentType === "string" && documentTypes.has(rawDocumentType)
      ? rawDocumentType
      : null;
  if (kind === "DOCUMENT" && !documentType) {
    return jsonError("Choose a valid document type.", 400);
  }
  const files = fileEntries as File[];
  const mediaKind = kind as "PHOTO" | "DOCUMENT";
  const selectedDocumentType = documentType as
    | "PROPERTY_OWNERSHIP"
    | "LAND_TITLE"
    | "OCCUPANCY_PERMIT"
    | "VEHICLE_REGISTRATION"
    | "OTHER"
    | null;
  const currentCounts = await prisma.listingMedia.groupBy({
    by: ["kind"],
    where: { listingId },
    _count: { _all: true },
  });
  const existingCount = currentCounts.find((item) => item.kind === mediaKind)?._count._all ?? 0;
  const maximumCount = mediaKind === "PHOTO" ? maxSellerListingPhotos : MAX_LISTING_DOCUMENTS;
  if (existingCount + files.length > maximumCount) {
    return jsonError(`A product can have up to ${maximumCount} ${mediaKind === "PHOTO" ? "photos" : "documents"}.`, 400);
  }

  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (
    totalBytes > MAX_LISTING_MEDIA_BYTES ||
    files.some((file) => file.size > listingMediaLimit(mediaKind))
  ) {
    return jsonError("One or more files exceed the allowed upload size.", 413);
  }
  const prepared = await Promise.all(files.map(async (file) => {
    const content = new Uint8Array(await file.arrayBuffer());
    if (!isSupportedListingMedia(kind, file.type, content)) {
      throw new Error("UPLOAD_TYPE_INVALID");
    }
    return {
      fileName: safeListingFileName(file.name, file.type),
      mimeType: file.type,
      size: content.length,
      content,
      kind: mediaKind,
      documentType: mediaKind === "DOCUMENT" ? selectedDocumentType : null,
    };
  })).catch((error: unknown) => {
    if (error instanceof Error && error.message === "UPLOAD_TYPE_INVALID") return null;
    throw error;
  });
  if (!prepared) return jsonError("Upload valid JPEG, PNG, WebP photos or PDF documents.", 415);

  await prisma.$transaction(async (transaction) => {
    await transaction.listingMedia.createMany({
      data: prepared.map((file) => ({ listingId, ...file })),
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_LISTING_MEDIA_UPLOADED",
        resourceType: "Listing",
        resourceId: listingId,
        details: {
          actorRole: "Seller",
          kind: mediaKind,
          count: prepared.length,
          category: listing.category,
        },
        ...getAuditRequestMetadata(request),
      },
    });
  });

  return NextResponse.json(
    { success: true, uploaded: prepared.length },
    { headers: { "Cache-Control": "no-store" } },
  );
}
