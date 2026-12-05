import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";

const paymentMethods = new Set(["MANUAL_CASH", "BANK_TRANSFER", "MOBILE_MONEY", "OTHER"]);

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This payment submission is not allowed.", 403);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter payment details and try again.", 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return jsonError("Enter payment details and try again.", 400);
  const listingId = "listingId" in body && typeof body.listingId === "string" ? body.listingId : "";
  const method = "method" in body && typeof body.method === "string" ? body.method : "";
  const reference = "reference" in body && typeof body.reference === "string" ? body.reference.trim() : "";
  if (!listingId || !paymentMethods.has(method) || reference.length < 3 || reference.length > 120) {
    return jsonError("Choose a payment method and enter a valid payment reference.", 400);
  }

  const prisma = getPrisma();
  const [listing, settings] = await Promise.all([
    prisma.listing.findFirst({
      where: { id: listingId, sellerId: seller.id },
      select: { id: true, publicId: true, title: true, listingType: true },
    }),
    prisma.systemSetting.findMany({
      where: { key: { in: ["listing_sale_fee_rwf", "listing_rental_fee_rwf", "enabled_payment_methods"] } },
      select: { key: true, value: true },
    }),
  ]);
  if (!listing || !listing.listingType) return jsonError("Product not found.", 404);
  const settingMap = new Map(settings.map(({ key, value }) => [key, value]));
  const enabled = (settingMap.get("enabled_payment_methods") ?? "MOBILE_MONEY,BANK_TRANSFER,MANUAL_CASH,OTHER").split(",").map((value) => value.trim());
  if (!enabled.includes(method)) return jsonError("This payment method is currently unavailable.", 400);
  const purpose = listing.listingType === "SALE" ? "LISTING_SALE_FEE" : "LISTING_RENTAL_FEE";
  const amount = Number(settingMap.get(listing.listingType === "SALE" ? "listing_sale_fee_rwf" : "listing_rental_fee_rwf") ?? (listing.listingType === "SALE" ? "500" : "300"));
  if (!Number.isSafeInteger(amount) || amount <= 0) return jsonError("The configured listing fee is unavailable. Contact ILS support.", 503);
  const existingPayment = await prisma.payment.findFirst({
    where: { listingId, purpose, status: "PENDING" },
    select: { id: true },
  });
  if (existingPayment) return jsonError("A payment for this product is already awaiting review.", 409);

  const payment = await prisma.$transaction(async (transaction) => {
    const created = await transaction.payment.create({
      data: {
        payerId: seller.id,
        listingId,
        purpose,
        amount: String(amount),
        currency: "RWF",
        method: method as "MANUAL_CASH" | "BANK_TRANSFER" | "MOBILE_MONEY" | "OTHER",
        status: "PENDING",
        reference,
        notes: `Seller-submitted listing fee for ${listing.publicId}`,
      },
      select: { id: true, publicId: true },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_LISTING_FEE_SUBMITTED",
        resourceType: "Payment",
        resourceId: created.id,
        details: { actorRole: "Seller", listingId, method, amount, status: "PENDING" },
        ...getAuditRequestMetadata(request),
      },
    });
    return created;
  });
  return NextResponse.json(
    { success: true, reference: payment.publicId },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
