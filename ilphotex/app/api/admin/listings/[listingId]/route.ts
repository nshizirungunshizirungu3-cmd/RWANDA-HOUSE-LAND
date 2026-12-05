import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { getPrisma } from "@/lib/prisma";

const categories = ["HOUSE", "LAND", "CAR", "OTHER"] as const;
const listingTypes = ["SALE", "RENT"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readChoice<const Values extends readonly string[]>(
  value: unknown,
  choices: Values,
): Values[number] | null | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "") return null;
  return choices.find((choice) => choice === value);
}

function normalizeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "listings.manage"))) {
    return jsonError("You do not have permission to edit listings.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid listing details.", 400);
  }
  if (!isRecord(body)) {
    return jsonError("Enter valid listing details.", 400);
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : null;
  const category = readChoice(body.category, categories);
  const listingType = readChoice(body.listingType, listingTypes);
  const price = typeof body.price === "string" ? body.price.trim() : null;
  const location =
    typeof body.location === "string" ? body.location.trim() : null;
  const imageUrlsText =
    typeof body.imageUrls === "string" ? body.imageUrls : null;

  if (!title || title.length > 200) {
    return jsonError("Title is required and must be 200 characters or fewer.", 400);
  }
  if (description === null || description.length > 5000) {
    return jsonError("Description must be 5,000 characters or fewer.", 400);
  }
  if (category === undefined) {
    return jsonError("Choose a valid property category.", 400);
  }
  if (listingType === undefined) {
    return jsonError("Choose a valid listing type.", 400);
  }
  if (price === null || (price !== "" && !/^\d{1,14}(\.\d{1,2})?$/.test(price))) {
    return jsonError("Enter a non-negative price with up to two decimals.", 400);
  }
  if (location === null || location.length > 200) {
    return jsonError("Location must be 200 characters or fewer.", 400);
  }
  if (imageUrlsText === null || imageUrlsText.length > 42000) {
    return jsonError("Enter valid photo URLs.", 400);
  }

  const rawImageUrls = imageUrlsText
    .split(/\r?\n/)
    .map((url) => url.trim())
    .filter(Boolean)
  if (rawImageUrls.length > 20 || rawImageUrls.some((url) => url.length > 2048)) {
    return jsonError("Add no more than 20 valid HTTP or HTTPS photo URLs.", 400);
  }
  const normalizedImageUrls = rawImageUrls.map(normalizeHttpUrl);
  if (normalizedImageUrls.some((url) => url === null)) {
    return jsonError("Add no more than 20 valid HTTP or HTTPS photo URLs.", 400);
  }
  const imageUrls = normalizedImageUrls.filter(
    (url): url is string => url !== null,
  );

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.listing.updateMany({
      where: { id: listingId },
      data: {
        title,
        description: description || null,
        category,
        listingType,
        price: price === "" ? null : price,
        location: location || null,
        imageUrls,
      },
    });
    if (result.count !== 1) return false;

    await transaction.listingAuditLog.create({
      data: {
        listingId,
        adminId: admin.id,
        action: "DETAILS_UPDATED",
        description: "Updated listing details.",
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "LISTING_DETAILS_UPDATED",
        resourceType: "Listing",
        resourceId: listingId,
        details: {
          fields: [
            "title",
            "description",
            "category",
            "listingType",
            "price",
            "location",
            "imageUrls",
          ],
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!updated) {
    return jsonError("Listing not found.", 404);
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
