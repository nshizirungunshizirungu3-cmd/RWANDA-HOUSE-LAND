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
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This deal submission is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid deal details.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid deal details.", 400);
  const inquiryId =
    typeof body.customerInquiryId === "string" ? body.customerInquiryId.trim() : "";
  const amount =
    typeof body.amount === "string" ? body.amount.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  if (
    !inquiryId ||
    inquiryId.length > 40 ||
    !/^\d{1,14}(\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0 ||
    notes.length > 500
  ) {
    return jsonError("Check the customer inquiry, amount, and notes.", 400);
  }

  const prisma = getPrisma();
  const activeAssignments = await prisma.sellerAgentAssignment.findMany({
    where: { agentId: agent.id, status: "ACTIVE" },
    select: { sellerId: true },
  });
  const inquiry = await prisma.customerInquiry.findFirst({
    where: {
      id: inquiryId,
      assignedAgentId: agent.id,
      status: { in: ["OPEN", "ASSIGNED"] },
      listing: {
        is: {
          status: "APPROVED",
          listingType: { in: ["SALE", "RENT"] },
          OR: [
            { assignedAgentId: agent.id },
            { sellerId: { in: activeAssignments.map((item) => item.sellerId) } },
          ],
        },
      },
    },
    select: {
      id: true,
      customerId: true,
      listing: {
        select: {
          id: true,
          sellerId: true,
          listingType: true,
          status: true,
          price: true,
        },
      },
    },
  });
  const listing = inquiry?.listing;
  if (
    !inquiry ||
    !listing ||
    (listing.listingType !== "SALE" && listing.listingType !== "RENT")
  ) {
    return jsonError("Choose an open inquiry for one of your approved listings.", 404);
  }
  const listingType = listing.listingType;

  const settingRows = await prisma.systemSetting.findMany({
    where: { key: "platform_fee_rate" },
    select: { value: true },
  });
  const platformFeeRate = settingRows[0]?.value ?? "2.5";
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(platformFeeRate)) {
    return jsonError("The platform fee is not configured correctly. Contact ILS support.", 503);
  }
  const platformFee = percentageAmount(amount, platformFeeRate);

  const transaction = await prisma.$transaction(async (database) => {
    const existing = await database.propertyTransaction.findFirst({
      where: { listingId: listing.id, status: "PENDING" },
      select: { id: true },
    });
    if (existing) return null;

    const created = await database.propertyTransaction.create({
      data: {
        listingId: listing.id,
        sellerId: listing.sellerId,
        agentId: agent.id,
        customerId: inquiry.customerId,
        transactionType: listingType,
        amount,
        platformFeeRate,
        platformFee,
        status: "PENDING",
        completionNotes: notes || null,
      },
      select: { id: true },
    });
    await database.adminAuditEvent.create({
      data: {
        actorName: agent.name,
        action: "AGENT_DEAL_SUBMITTED",
        resourceType: "PropertyTransaction",
        resourceId: created.id,
        details: {
          actorRole: "Agent",
          listingId: listing.id,
          customerInquiryId: inquiry.id,
          transactionType: listingType,
          amount,
          status: "PENDING",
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
    { success: true, transactionId: transaction.id },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
