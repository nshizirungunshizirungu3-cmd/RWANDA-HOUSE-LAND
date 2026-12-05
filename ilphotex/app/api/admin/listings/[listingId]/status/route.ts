import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { getPrisma } from "@/lib/prisma";

const reviewStatuses = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
type ReviewStatus = (typeof reviewStatuses)[number];

function isReviewStatus(value: unknown): value is ReviewStatus {
  return typeof value === "string" && reviewStatuses.some((status) => status === value);
}

function canTransition(from: string, to: ReviewStatus) {
  if (from === "PENDING") return to === "APPROVED" || to === "REJECTED";
  if (from === "APPROVED") return to === "SUSPENDED";
  if (from === "REJECTED") return to === "PENDING";
  if (from === "SUSPENDED") return to === "APPROVED";
  return false;
}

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
    return jsonError("You do not have permission to manage listings.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a valid moderation action.", 400);
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    !isReviewStatus(body.status)
  ) {
    return jsonError("Choose a valid moderation action.", 400);
  }

  const nextStatus = body.status;
  const reason =
    "reason" in body && typeof body.reason === "string"
      ? body.reason.trim()
      : "";
  if (
    (nextStatus === "REJECTED" || nextStatus === "SUSPENDED") &&
    (reason.length < 5 || reason.length > 500)
  ) {
    return jsonError("Enter a reason between 5 and 500 characters.", 400);
  }
  if (reason.length > 500) {
    return jsonError("Reason must be 500 characters or fewer.", 400);
  }

  const { listingId } = await context.params;
  const prisma = getPrisma();
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, status: true },
  });
  if (!listing) {
    return jsonError("Listing not found.", 404);
  }
  if (!canTransition(listing.status, nextStatus)) {
    return jsonError("This listing cannot be changed to that status.", 409);
  }

  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.listing.updateMany({
      where: { id: listing.id, status: listing.status },
      data: { status: nextStatus },
    });
    if (result.count !== 1) {
      return false;
    }

    await transaction.listingStatusHistory.create({
      data: {
        listingId: listing.id,
        adminId: admin.id,
        fromStatus: listing.status,
        toStatus: nextStatus,
        reason: reason || null,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "LISTING_STATUS_CHANGED",
        resourceType: "Listing",
        resourceId: listing.id,
        details: {
          from: listing.status,
          to: nextStatus,
          reason: reason || null,
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!updated) {
    return jsonError("This listing changed. Refresh and try again.", 409);
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
