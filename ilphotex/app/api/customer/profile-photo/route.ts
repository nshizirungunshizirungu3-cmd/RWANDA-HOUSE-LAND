import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation, isSupportedListingMedia } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

const maxPhotoBytes = 2 * 1024 * 1024;
const maxRequestBytes = maxPhotoBytes + 64 * 1024;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in with a Customer account.", 401);
  const profile = await getPrisma().marketplaceUser.findUnique({
    where: { id: customer.id },
    select: { profilePhotoBytes: true, profilePhotoMimeType: true },
  });
  if (!profile?.profilePhotoBytes || !profile.profilePhotoMimeType) {
    return jsonError("No profile photo has been uploaded.", 404);
  }
  return new NextResponse(new Uint8Array(profile.profilePhotoBytes), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Length": String(profile.profilePhotoBytes.length),
      "Content-Type": profile.profilePhotoMimeType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in with a Customer account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This profile photo upload is not allowed.", 403);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(contentLength) || contentLength < 1) {
    return jsonError("A valid upload size is required.", 411);
  }
  if (contentLength > maxRequestBytes) {
    return jsonError("Profile photos must be no larger than 2 MB.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Choose a valid profile photo to upload.", 400);
  }
  const file = formData.get("file");
  if (
    formData.getAll("file").length !== 1 ||
    [...formData.keys()].some((key) => key !== "file") ||
    !(file instanceof File) ||
    !file.size
  ) {
    return jsonError("Choose one profile photo to upload.", 400);
  }
  if (file.size > maxPhotoBytes) {
    return jsonError("Profile photos must be no larger than 2 MB.", 413);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isSupportedListingMedia("PHOTO", file.type, bytes)) {
    return jsonError("Upload a valid JPEG, PNG, or WebP profile photo.", 415);
  }

  const prisma = getPrisma();
  await prisma.$transaction(async (transaction) => {
    await transaction.marketplaceUser.update({
      where: { id: customer.id },
      data: { profilePhotoBytes: bytes, profilePhotoMimeType: file.type },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customer.name,
        action: "CUSTOMER_PROFILE_PHOTO_UPDATED",
        resourceType: "MarketplaceUser",
        resourceId: customer.id,
        details: { actorRole: "Customer", mimeType: file.type, size: bytes.length },
        ...getAuditRequestMetadata(request),
      },
    });
  });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
