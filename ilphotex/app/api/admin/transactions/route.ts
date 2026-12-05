import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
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

function percentageAmount(amountValue: string, rateValue: string) {
  const [whole, fraction = ""] = amountValue.split(".");
  const [rateWhole, rateFraction = ""] = rateValue.split(".");
  const hundred = BigInt(100);
  const amountCents = BigInt(whole) * hundred + BigInt(fraction.padEnd(2, "0"));
  const rateBasisPoints =
    BigInt(rateWhole) * hundred + BigInt(rateFraction.padEnd(2, "0"));
  const cents = (amountCents * rateBasisPoints + BigInt(5000)) / BigInt(10000);
  return `${cents / hundred}.${String(cents % hundred).padStart(2, "0")}`;
}

export async function POST(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "payments.manage"))) {
    return jsonError("You do not have permission to record transactions.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This transaction request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid transaction details.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid transaction details.", 400);

  const listingId = typeof body.listingId === "string" ? body.listingId.trim() : "";
  const customerId =
    typeof body.customerId === "string" ? body.customerId.trim() : "";
  const amount =
    typeof body.amount === "string" ? body.amount.trim() : "";
  const notes =
    typeof body.notes === "string" ? body.notes.trim() : "";
  if (
    !listingId ||
    listingId.length > 40 ||
    !/^\d{1,14}(\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0 ||
    notes.length > 500
  ) {
    return jsonError("Check the listing, amount, and notes.", 400);
  }

  const prisma = getPrisma();
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      title: true,
      status: true,
      listingType: true,
      sellerId: true,
      assignedAgentId: true,
    },
  });
  if (!listing) return jsonError("Listing not found.", 404);
  if (
    listing.status !== "APPROVED" ||
    (listing.listingType !== "SALE" && listing.listingType !== "RENT")
  ) {
    return jsonError("Only approved sale or rental listings can be transacted.", 409);
  }
  if (customerId) {
    const customer = await prisma.marketplaceUser.findFirst({
      where: { id: customerId, role: "CUSTOMER", isActive: true },
      select: { id: true },
    });
    if (!customer) return jsonError("Active customer not found.", 404);
  }

  const settingRows = await prisma.systemSetting.findMany({
    where: { key: { in: ["platform_fee_rate", "agent_commission_rate", "agent_commission_basis"] } },
    select: { key: true, value: true },
  });
  const settings = new Map(settingRows.map(({ key, value }) => [key, value]));
  const platformFeeRate = settings.get("platform_fee_rate") ?? "2.5";
  const platformFee = percentageAmount(amount, platformFeeRate);

  const transaction = await prisma.$transaction(async (database) => {
    const existing = await database.propertyTransaction.findFirst({
      where: { listingId, status: "PENDING" },
      select: { id: true },
    });
    if (existing) return null;

    const created = await database.propertyTransaction.create({
      data: {
        listingId,
        sellerId: listing.sellerId,
        agentId: listing.assignedAgentId,
        customerId: customerId || null,
        transactionType: listing.listingType === "SALE" ? "SALE" : "RENT",
        amount,
        platformFeeRate,
        platformFee,
        status: "PENDING",
        completionNotes: notes || null,
      },
      select: {
        id: true,
        amount: true,
        platformFee: true,
        status: true,
      },
    });
    await database.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "PROPERTY_TRANSACTION_RECORDED",
        resourceType: "PropertyTransaction",
        resourceId: created.id,
        details: {
          listingId,
          transactionType: listing.listingType,
          amount,
          platformFee,
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return created;
  });
  if (!transaction) {
    return jsonError("This listing already has a pending transaction.", 409);
  }

  return NextResponse.json(
    { transaction },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
