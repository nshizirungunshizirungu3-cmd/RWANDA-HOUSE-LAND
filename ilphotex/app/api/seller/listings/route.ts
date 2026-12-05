import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { Prisma } from "@/generated/prisma/client";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";
import {
  parseSellerCategoryDetails,
  parseSellerHouseFeatures,
  parseSellerRentalTerms,
} from "@/lib/seller-listing-validation";
import { sanitizeSellerRichText, sellerRichTextLimits } from "@/lib/seller-rich-text";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This listing request is not allowed.", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter the product details and try again.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter the product details and try again.", 400);

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category : "";
  const listingType = typeof body.listingType === "string" ? body.listingType : "";
  const rentalTerms = parseSellerRentalTerms(listingType, body.rentalPeriod, body.availableFrom, body.availableUntil);
  const descriptionContent = sanitizeSellerRichText(body.description);
  const categoryDetailsContent = sanitizeSellerRichText(body.categoryDetails ?? "");
  const categoryDetails = parseSellerCategoryDetails(category, categoryDetailsContent?.html, body.landUpi);
  const houseFeatures = parseSellerHouseFeatures(category, body.houseFeatures);
  const price = typeof body.price === "string" ? body.price.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const hasLatitude = body.latitude !== undefined && body.latitude !== null;
  const hasLongitude = body.longitude !== undefined && body.longitude !== null;
  const latitude = typeof body.latitude === "number" ? body.latitude : null;
  const longitude = typeof body.longitude === "number" ? body.longitude : null;

  if (
    title.length < 3 ||
    title.length > 200 ||
    !["HOUSE", "LAND", "CAR", "OTHER"].includes(category) ||
    !["SALE", "RENT"].includes(listingType) ||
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
    !hasLatitude ||
    !hasLongitude ||
    hasLatitude !== hasLongitude ||
    (hasLatitude &&
      (latitude === null ||
        longitude === null ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180))
  ) {
    return jsonError("Check the required product details and try again.", 400);
  }

  const prisma = getPrisma();
  const assignment = await prisma.sellerAgentAssignment.findFirst({
    where: { sellerId: seller.id, status: "ACTIVE" },
    orderBy: { assignedAt: "desc" },
    select: { agentId: true },
  });
  const listing = await prisma.$transaction(async (transaction) => {
    const created = await transaction.listing.create({
      data: {
        title,
        category: category as "HOUSE" | "LAND" | "CAR" | "OTHER",
        listingType: listingType as "SALE" | "RENT",
        ...rentalTerms,
        ...categoryDetails,
        houseFeatures: houseFeatures ?? Prisma.DbNull,
        price,
        location,
        latitude,
        longitude,
        description: descriptionContent.html,
        sellerId: seller.id,
        assignedAgentId: assignment?.agentId ?? null,
        status: "PENDING",
      },
      select: { id: true, publicId: true },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_LISTING_SUBMITTED",
        resourceType: "Listing",
        resourceId: created.id,
        details: { actorRole: "Seller", status: "PENDING" },
        ...getAuditRequestMetadata(request),
      },
    });
    return created;
  });

  return NextResponse.json(
    { success: true, listingId: listing.id, reference: listing.publicId },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
