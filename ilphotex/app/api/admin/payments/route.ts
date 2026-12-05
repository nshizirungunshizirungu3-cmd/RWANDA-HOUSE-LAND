import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const purposes = [
  "LISTING_SALE_FEE",
  "LISTING_RENTAL_FEE",
  "PROPERTY_TRANSACTION",
  "OTHER",
] as const;
const methods = ["MANUAL_CASH", "BANK_TRANSFER", "MOBILE_MONEY", "OTHER"] as const;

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
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "payments.manage"))) {
    return jsonError("You do not have permission to record payments.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This payment request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid payment details.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid payment details.", 400);

  const purpose =
    typeof body.purpose === "string"
      ? purposes.find((item) => item === body.purpose)
      : undefined;
  const method =
    typeof body.method === "string"
      ? methods.find((item) => item === body.method)
      : undefined;
  const amountText = typeof body.amount === "string" ? body.amount.trim() : "";
  const payerId = typeof body.payerId === "string" ? body.payerId.trim() : "";
  const listingId = typeof body.listingId === "string" ? body.listingId.trim() : "";
  const transactionId =
    typeof body.transactionId === "string" ? body.transactionId.trim() : "";
  const reference =
    typeof body.reference === "string" ? body.reference.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  if (!purpose) {
    return jsonError("Choose a valid payment purpose.", 400);
  }
  if (!method) {
    return jsonError("Choose a valid manual payment method.", 400);
  }
  if (!/^\d{1,14}(\.\d{1,2})?$/.test(amountText) || Number(amountText) <= 0) {
    return jsonError("Enter a positive RWF amount.", 400);
  }
  if (reference.length > 120 || notes.length > 500) {
    return jsonError("Reference or notes exceed the allowed length.", 400);
  }
  if (
    (purpose === "LISTING_SALE_FEE" || purpose === "LISTING_RENTAL_FEE") &&
    !listingId
  ) {
    return jsonError("A listing is required for a listing fee.", 400);
  }
  if (purpose === "PROPERTY_TRANSACTION" && !transactionId) {
    return jsonError("A transaction is required for this payment.", 400);
  }

  const prisma = getPrisma();
  const settings = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: [
          "listing_sale_fee_rwf",
          "listing_rental_fee_rwf",
          "enabled_payment_methods",
        ],
      },
    },
    select: { key: true, value: true },
  });
  const settingMap = new Map(settings.map(({ key, value }) => [key, value]));
  const enabledMethods = (settingMap.get("enabled_payment_methods") ??
    methods.join(","))
    .split(",")
    .map((item) => item.trim());
  if (!enabledMethods.includes(method)) {
    return jsonError("This manual payment method is disabled in System Settings.", 400);
  }
  const expectedFee =
    purpose === "LISTING_SALE_FEE"
      ? Number(settingMap.get("listing_sale_fee_rwf") ?? "500")
      : purpose === "LISTING_RENTAL_FEE"
        ? Number(settingMap.get("listing_rental_fee_rwf") ?? "300")
        : null;
  if (expectedFee !== null && Number(amountText) !== expectedFee) {
    return jsonError(`The configured listing fee is RWF ${expectedFee}.`, 400);
  }

  const [payer, listing, transaction] = await Promise.all([
    payerId
      ? prisma.marketplaceUser.findUnique({
          where: { id: payerId },
          select: { id: true },
        })
      : null,
    listingId
      ? prisma.listing.findUnique({
          where: { id: listingId },
          select: { id: true, sellerId: true, listingType: true },
        })
      : null,
    transactionId
      ? prisma.propertyTransaction.findUnique({
          where: { id: transactionId },
          select: { id: true, status: true },
        })
      : null,
  ]);
  if (payerId && !payer) return jsonError("Payer not found.", 404);
  if (listingId && !listing) return jsonError("Listing not found.", 404);
  if (transactionId && !transaction) {
    return jsonError("Property transaction not found.", 404);
  }
  if (
    (purpose === "LISTING_SALE_FEE" && listing?.listingType !== "SALE") ||
    (purpose === "LISTING_RENTAL_FEE" && listing?.listingType !== "RENT")
  ) {
    return jsonError("The listing type does not match this fee.", 400);
  }

  const payment = await prisma.$transaction(async (database) => {
    const record = await database.payment.create({
      data: {
        purpose,
        method,
        amount: amountText,
        payerId: payer?.id ?? listing?.sellerId ?? null,
        listingId: listing?.id ?? null,
        transactionId: transaction?.id ?? null,
        reference: reference || null,
        notes: notes || null,
        status: "PENDING",
        recordedByAdminId: admin.id,
      },
      select: { id: true, amount: true, purpose: true, status: true },
    });
    await database.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "PAYMENT_RECORDED",
        resourceType: "Payment",
        resourceId: record.id,
        details: { purpose, amount: amountText, status: record.status },
        ...getAuditRequestMetadata(request),
      },
    });
    return record;
  });

  return NextResponse.json(
    { payment },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
