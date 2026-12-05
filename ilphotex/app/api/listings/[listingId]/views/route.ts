import { NextRequest, NextResponse } from "next/server";
import { getSignedInCustomer } from "@/lib/customer-support-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ listingId: string }> },
) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: "This view could not be recorded." }, { status: 403 });
  }
  const { listingId } = await context.params;
  const prisma = getPrisma();
  const customer = await getSignedInCustomer();
  const recorded = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.listing.updateMany({
      where: { id: listingId, status: "APPROVED" },
      data: { viewCount: { increment: 1 } },
    });
    if (updated.count !== 1) return false;
    if (customer) {
      await transaction.customerRecentlyViewedListing.upsert({
        where: {
          customerId_listingId: {
            customerId: customer.id,
            listingId,
          },
        },
        create: { customerId: customer.id, listingId },
        update: {
          lastViewedAt: new Date(),
          viewCount: { increment: 1 },
        },
      });
    }
    return true;
  });
  if (!recorded) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
