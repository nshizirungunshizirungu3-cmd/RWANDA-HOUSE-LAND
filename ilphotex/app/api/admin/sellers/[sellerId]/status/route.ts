import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const sellerStatuses = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
type SellerStatus = (typeof sellerStatuses)[number];

function isSellerStatus(value: unknown): value is SellerStatus {
  return typeof value === "string" && sellerStatuses.some((status) => status === value);
}

function canTransition(from: SellerStatus, to: SellerStatus) {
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
  context: { params: Promise<{ sellerId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "sellers.manage"))) {
    return jsonError("You do not have permission to manage sellers.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This seller update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a valid seller review action.", 400);
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    !isSellerStatus(body.status)
  ) {
    return jsonError("Choose a valid seller status.", 400);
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

  const { sellerId } = await context.params;
  const prisma = getPrisma();
  const seller = await prisma.marketplaceUser.findFirst({
    where: { id: sellerId, role: "SELLER" },
    select: { id: true, sellerStatus: true },
  });
  if (!seller || !seller.sellerStatus) {
    return jsonError("Seller not found.", 404);
  }
  if (!canTransition(seller.sellerStatus, nextStatus)) {
    return jsonError("This seller cannot be changed to that status.", 409);
  }

  const updated = await prisma.$transaction(async (transaction) => {
    const result = await transaction.marketplaceUser.updateMany({
      where: {
        id: seller.id,
        role: "SELLER",
        sellerStatus: seller.sellerStatus,
      },
      data: { sellerStatus: nextStatus },
    });
    if (result.count !== 1) {
      return false;
    }

    await transaction.sellerStatusHistory.create({
      data: {
        sellerId: seller.id,
        adminId: admin.id,
        fromStatus: seller.sellerStatus,
        toStatus: nextStatus,
        reason: reason || null,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: `SELLER_${nextStatus}`,
        resourceType: "seller",
        resourceId: seller.id,
        details: {
          fromStatus: seller.sellerStatus,
          toStatus: nextStatus,
          reason: reason || null,
        },
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
    return true;
  });
  if (!updated) {
    return jsonError("This seller changed. Refresh and try again.", 409);
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
