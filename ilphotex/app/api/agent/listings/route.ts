import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import safeImageUrl from "@/lib/safe-image-url";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This listing request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter the listing details and try again.", 400);
  }
  if (!isRecord(body)) {
    return jsonError("Enter the listing details and try again.", 400);
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category : "";
  const listingType = typeof body.listingType === "string" ? body.listingType : "";
  const priceText = typeof body.price === "string" ? body.price.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const imageUrlsText =
    typeof body.imageUrls === "string" ? body.imageUrls : "";
  const sellerId = typeof body.sellerId === "string" ? body.sellerId : "";
  const hasLatitude = body.latitude !== undefined && body.latitude !== null;
  const hasLongitude = body.longitude !== undefined && body.longitude !== null;
  const latitude = typeof body.latitude === "number" ? body.latitude : null;
  const longitude = typeof body.longitude === "number" ? body.longitude : null;
  if (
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
    return jsonError("Choose a valid map location or clear the map pin.", 400);
  }
  if (
    title.length < 3 ||
    title.length > 200 ||
    !["HOUSE", "LAND", "CAR", "OTHER"].includes(category) ||
    !["SALE", "RENT"].includes(listingType) ||
    !/^\d{1,14}(\.\d{1,2})?$/.test(priceText) ||
    Number(priceText) <= 0 ||
    location.length < 3 ||
    location.length > 500 ||
    description.length < 10 ||
    description.length > 5000 ||
    imageUrlsText.length > 42000
  ) {
    return jsonError("Check the required listing details and try again.", 400);
  }

  const imageUrls = imageUrlsText
    .split(/\r?\n/)
    .map((url) => url.trim())
    .filter(Boolean);
  if (
    imageUrls.length > 20 ||
    imageUrls.some((url) => {
      const safeUrl = safeImageUrl(url);
      return !safeUrl || !safeUrl.startsWith("https://");
    })
  ) {
    return jsonError("Use up to 20 valid HTTPS photo URLs.", 400);
  }

  const prisma = getPrisma();
  let verifiedSellerId: string | null = null;
  if (sellerId) {
    const assignment = await prisma.sellerAgentAssignment.findFirst({
      where: { agentId: agent.id, sellerId, status: "ACTIVE" },
      select: { sellerId: true },
    });
    if (!assignment) {
      return jsonError("Choose a seller currently assigned to you.", 403);
    }
    verifiedSellerId = assignment.sellerId;
  }

  const listing = await prisma.$transaction(async (transaction) => {
    const created = await transaction.listing.create({
      data: {
        title,
        category: category as "HOUSE" | "LAND" | "CAR" | "OTHER",
        listingType: listingType as "SALE" | "RENT",
        price: priceText,
        location,
        latitude,
        longitude,
        description,
        imageUrls,
        sellerId: verifiedSellerId,
        assignedAgentId: agent.id,
        status: "PENDING",
      },
      select: { id: true },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_LISTING_SUBMITTED",
        resourceType: "Listing",
        resourceId: created.id,
        details: {
          actorRole: "Agent",
          sellerId: verifiedSellerId,
          status: "PENDING",
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return created;
  });

  return NextResponse.json(
    { success: true, listingId: listing.id },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
