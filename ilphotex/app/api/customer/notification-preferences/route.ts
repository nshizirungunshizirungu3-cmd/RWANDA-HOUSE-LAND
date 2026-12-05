import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

const preferenceKeys = [
  "listingUpdates",
  "inquiryUpdates",
  "messageUpdates",
  "dealUpdates",
  "accountUpdates",
] as const;

export async function PATCH(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Sign in with a Customer account." }, { status: 401 });
  }
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: "This preferences update is not allowed." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter valid notification preferences." }, { status: 400 });
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== preferenceKeys.length ||
    Object.keys(body).some((key) => !preferenceKeys.includes(key as (typeof preferenceKeys)[number])) ||
    preferenceKeys.some((key) => typeof (body as Record<string, unknown>)[key] !== "boolean")
  ) {
    return NextResponse.json({ error: "Enter valid notification preferences." }, { status: 400 });
  }

  const preferences = Object.fromEntries(
    preferenceKeys.map((key) => [key, (body as Record<string, boolean>)[key]]),
  );
  const prisma = getPrisma();
  await prisma.$transaction(async (transaction) => {
    await transaction.marketplaceUser.update({
      where: { id: customer.id },
      data: { notificationPreferences: preferences },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customer.name,
        action: "CUSTOMER_NOTIFICATION_PREFERENCES_UPDATED",
        resourceType: "MarketplaceUser",
        resourceId: customer.id,
        details: { actorRole: "Customer" },
        ...getAuditRequestMetadata(request),
      },
    });
  });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
