import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import {
  isSameOriginMutation,
  isSupportedListingMedia,
  listingMediaLimit,
  MAX_LISTING_DOCUMENT_BYTES,
  MAX_LISTING_DOCUMENTS,
  MAX_LISTING_MEDIA_BYTES,
  MAX_LISTING_PHOTOS,
  safeListingFileName,
} from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const MAX_REQUEST_BYTES = MAX_LISTING_DOCUMENT_BYTES + 64 * 1024;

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
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "listings.manage"))) {
    return jsonError("You do not have permission to manage listing files.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This upload request is not allowed.", 403);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return jsonError("A valid upload size is required.", 411);
  }
  if (contentLength > MAX_REQUEST_BYTES) {
    return jsonError("The upload is too large.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Choose a valid file to upload.", 400);
  }

  const kind = formData.get("kind");
  const file = formData.get("file");
  if (
    formData.getAll("kind").length !== 1 ||
    formData.getAll("file").length !== 1 ||
    (kind !== "PHOTO" && kind !== "DOCUMENT") ||
    !(file instanceof File)
  ) {
    return jsonError("Choose one photo or PDF document.", 400);
  }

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
  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const listing = await transaction.listing.findUnique({
          where: { id: listingId },
          select: { id: true },
        });
        if (!listing) {
          return { ok: false as const, error: "Listing not found.", status: 404 };
        }

        const [count, total] = await Promise.all([
          transaction.listingMedia.count({ where: { listingId, kind } }),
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
            fileName: safeListingFileName(file.name, file.type),
            mimeType: file.type,
            size: bytes.length,
            content: bytes,
            uploadedByAdminId: admin.id,
          },
          select: { id: true, kind: true, fileName: true },
        });
        await transaction.listingAuditLog.create({
          data: {
            listingId,
            adminId: admin.id,
            action: "MEDIA_UPLOADED",
            description: `Uploaded ${kind === "PHOTO" ? "photo" : "property document"}: ${media.fileName}`,
          },
        });
        await transaction.adminAuditEvent.create({
          data: {
            adminId: admin.id,
            actorName: admin.name,
            action: "LISTING_MEDIA_UPLOADED",
            resourceType: "Listing",
            resourceId: listingId,
            details: { mediaId: media.id, kind },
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
