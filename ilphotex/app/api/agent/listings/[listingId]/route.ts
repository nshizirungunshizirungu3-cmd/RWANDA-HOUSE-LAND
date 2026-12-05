import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This listing update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid listing details.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid listing details.", 400);
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category : "";
  const listingType = typeof body.listingType === "string" ? body.listingType : "";
  const price = typeof body.price === "string" ? body.price.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const hasLatitude = body.latitude !== undefined && body.latitude !== null;
  const hasLongitude = body.longitude !== undefined && body.longitude !== null;
  const latitude = typeof body.latitude === "number" ? body.latitude : null;
  const longitude = typeof body.longitude === "number" ? body.longitude : null;

  if (
    title.length < 3 ||
    title.length > 200 ||
    !["HOUSE", "LAND", "CAR", "OTHER"].includes(category) ||
    !["SALE", "RENT"].includes(listingType) ||
    !/^\d{1,14}(\.\d{1,2})?$/.test(price) ||
    Number(price) <= 0 ||
    location.length < 3 ||
    location.length > 500 ||
    description.length < 10 ||
    description.length > 5000 ||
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
    return jsonError("Check the required listing details and map location.", 400);
  }

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const activeSellerAssignments = await prisma.sellerAgentAssignment.findMany({
    where: { agentId: agent.id, status: "ACTIVE" },
    select: { sellerId: true },
  });
  const result = await prisma.$transaction(async (transaction) => {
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
      select: { id: true, status: true },
    });
    if (!listing) {
      return { ok: false as const, error: "This listing is not available for Agent edits.", status: 404 };
    }

    const updated = await transaction.listing.updateMany({
      where: { id: listing.id, status: listing.status },
      data: {
        title,
        category: category as "HOUSE" | "LAND" | "CAR" | "OTHER",
        listingType: listingType as "SALE" | "RENT",
        price,
        location,
        latitude,
        longitude,
        description,
        ...(listing.status === "REJECTED" ? { status: "PENDING" } : {}),
      },
    });
    if (updated.count !== 1) {
      return { ok: false as const, error: "The listing changed. Refresh and retry.", status: 409 };
    }

    await transaction.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_LISTING_UPDATED",
        resourceType: "Listing",
        resourceId: listing.id,
        details: {
          actorRole: "Agent",
          previousStatus: listing.status,
          status: listing.status === "REJECTED" ? "PENDING" : listing.status,
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return {
      ok: true as const,
      status: listing.status === "REJECTED" ? "PENDING" : listing.status,
    };
  });
  if (!result.ok) return jsonError(result.error, result.status);

  return NextResponse.json(
    { success: true, status: result.status },
    { headers: { "Cache-Control": "no-store" } },
  );
}
