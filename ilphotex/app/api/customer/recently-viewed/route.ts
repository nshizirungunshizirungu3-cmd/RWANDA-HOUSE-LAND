import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

export async function DELETE(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Sign in with a Customer account." }, { status: 401 });
  }
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: "This history deletion is not allowed." }, { status: 403 });
  }
  const prisma = getPrisma();
  const deleted = await prisma.$transaction(async (transaction) => {
    const result = await transaction.customerRecentlyViewedListing.deleteMany({
      where: { customerId: customer.id },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customer.name,
        action: "CUSTOMER_VIEW_HISTORY_CLEARED",
        resourceType: "MarketplaceUser",
        resourceId: customer.id,
        details: { actorRole: "Customer", recordsDeleted: result.count },
        ...getAuditRequestMetadata(request),
      },
    });
    return result.count;
  });
  return NextResponse.json(
    { success: true, deleted },
    { headers: { "Cache-Control": "no-store" } },
  );
}
