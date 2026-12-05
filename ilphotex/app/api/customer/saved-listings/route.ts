import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in with a Customer account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This saved listing update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Choose a valid listing to save.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("listingId" in body) ||
    typeof body.listingId !== "string" ||
    body.listingId.length > 40 ||
    !("saved" in body) ||
    typeof body.saved !== "boolean"
  ) {
    return jsonError("Choose a valid listing to save.", 400);
  }

  const prisma = getPrisma();
  if (body.saved) {
    const listing = await prisma.listing.findFirst({
      where: { id: body.listingId, status: "APPROVED" },
      select: { id: true },
    });
    if (!listing) return jsonError("This listing is not available.", 404);
    await prisma.customerSavedListing.upsert({
      where: {
        customerId_listingId: {
          customerId: customer.id,
          listingId: listing.id,
        },
      },
      create: { customerId: customer.id, listingId: listing.id },
      update: {},
    });
  } else {
    await prisma.customerSavedListing.deleteMany({
      where: { customerId: customer.id, listingId: body.listingId },
    });
  }

  return NextResponse.json(
    { success: true, saved: body.saved },
    { headers: { "Cache-Control": "no-store" } },
  );
}
