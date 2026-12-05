import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { countMongoSupportThreads } from "@/lib/mongo-support";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import {
  parseSellerCategoryDetails,
  parseSellerHouseFeatures,
  parseSellerRentalTerms,
} from "@/lib/seller-listing-validation";
import { sanitizeSellerRichText, sellerRichTextLimits } from "@/lib/seller-rich-text";

const categories = ["HOUSE", "LAND", "CAR", "OTHER"] as const;
const listingTypes = ["SALE", "RENT"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This product update is not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid product details.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid product details.", 400);

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = categories.find((value) => value === body.category);
  const listingType = listingTypes.find((value) => value === body.listingType);
  const rentalTerms = parseSellerRentalTerms(listingType, body.rentalPeriod, body.availableFrom, body.availableUntil);
  const descriptionContent = sanitizeSellerRichText(body.description);
  const categoryDetailsContent = sanitizeSellerRichText(body.categoryDetails ?? "");
  const categoryDetails = parseSellerCategoryDetails(category, categoryDetailsContent?.html, body.landUpi);
  const houseFeatures = parseSellerHouseFeatures(category, body.houseFeatures);
  const price = typeof body.price === "string" ? body.price.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const latitude = body.latitude;
  const longitude = body.longitude;

  if (
    title.length < 3 ||
    title.length > 200 ||
    !category ||
    !listingType ||
    !rentalTerms ||
    !categoryDetails ||
    houseFeatures === undefined ||
    !descriptionContent ||
    !categoryDetailsContent ||
    descriptionContent.plainText.length < 10 ||
    descriptionContent.plainText.length > sellerRichTextLimits.description ||
    (category !== "HOUSE" && categoryDetailsContent.plainText.length < 10) ||
    categoryDetailsContent.plainText.length > sellerRichTextLimits.categoryDetails ||
    !/^\d{1,14}(\.\d{1,2})?$/.test(price) ||
    Number(price) <= 0 ||
    location.length < 3 ||
    location.length > 500 ||
    !(
      (latitude === null && longitude === null) ||
      (typeof latitude === "number" &&
        typeof longitude === "number" &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180)
    )
  ) {
    return jsonError("Check the required product details and map coordinates.", 400);
  }

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const updated = await prisma.$transaction(async (transaction) => {
    const listing = await transaction.listing.findFirst({
      where: { publicId: listingId, sellerId: seller.id, status: { in: ["PENDING", "REJECTED"] } },
      select: { id: true, status: true },
    });
    if (!listing) return false;

    const result = await transaction.listing.updateMany({
      where: { id: listing.id, sellerId: seller.id, status: { in: ["PENDING", "REJECTED"] } },
      data: {
        title,
        category,
        listingType,
        ...rentalTerms,
        ...categoryDetails,
        houseFeatures: houseFeatures ?? Prisma.DbNull,
        price,
        location,
        description: descriptionContent.html,
        latitude,
        longitude,
        status: "PENDING",
      },
    });
    if (result.count !== 1) return false;

    await transaction.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_LISTING_UPDATED",
        resourceType: "Listing",
        resourceId: listing.id,
        details: { actorRole: "Seller", previousStatus: listing.status, status: "PENDING" },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });

  if (!updated) return jsonError("This product is no longer available for editing.", 404);
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This product deletion is not allowed.", 403);

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const deleted = await prisma.$transaction(async (transaction) => {
    const listing = await transaction.listing.findFirst({
      where: { publicId: listingId, sellerId: seller.id, status: "PENDING" },
      select: {
        id: true,
        statusHistory: { select: { id: true }, take: 1 },
        customerInquiries: { select: { id: true }, take: 1 },
        payments: { select: { id: true }, take: 1 },
        transactions: { select: { id: true }, take: 1 },
      },
    });
    const hasSupportThreads = listing
      ? (await countMongoSupportThreads({ listingId: listing.id })) > 0
      : false;
    if (
      !listing ||
      listing.statusHistory.length ||
      listing.customerInquiries.length ||
      listing.payments.length ||
      listing.transactions.length ||
      hasSupportThreads
    ) {
      return false;
    }

    const result = await transaction.listing.deleteMany({
      where: {
        id: listing.id,
        sellerId: seller.id,
        status: "PENDING",
        statusHistory: { none: {} },
        customerInquiries: { none: {} },
        payments: { none: {} },
        transactions: { none: {} },
      },
    });
    if (result.count !== 1) return false;

    await transaction.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_LISTING_DELETED",
        resourceType: "Listing",
        resourceId: listing.id,
        details: { actorRole: "Seller" },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });

  if (!deleted) {
    return jsonError("Only pending products without reviews, inquiries, payments, or support requests can be deleted.", 409);
  }
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
