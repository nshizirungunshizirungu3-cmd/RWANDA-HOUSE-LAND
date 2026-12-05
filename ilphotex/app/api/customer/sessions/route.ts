import { NextRequest, NextResponse } from "next/server";
import { MARKETPLACE_SESSION_COOKIE } from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { hashSessionToken } from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

export async function POST(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) {
    return NextResponse.json({ error: "Sign in with a Customer account." }, { status: 401 });
  }
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: "This session update is not allowed." }, { status: 403 });
  }
  const token = request.cookies.get(MARKETPLACE_SESSION_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) {
    return NextResponse.json({ error: "Your session expired. Sign in again." }, { status: 401 });
  }

  const prisma = getPrisma();
  const currentTokenHash = hashSessionToken(token);
  const result = await prisma.$transaction(async (transaction) => {
    const currentSession = await transaction.marketplaceUserSession.findFirst({
      where: { userId: customer.id, tokenHash: currentTokenHash, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!currentSession) return null;
    const deleted = await transaction.marketplaceUserSession.deleteMany({
      where: { userId: customer.id, tokenHash: { not: currentTokenHash } },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customer.name,
        action: "CUSTOMER_OTHER_SESSIONS_REVOKED",
        resourceType: "MarketplaceUser",
        resourceId: customer.id,
        details: { actorRole: "Customer", sessionsRevoked: deleted.count },
        ...getAuditRequestMetadata(request),
      },
    });
    return deleted.count;
  });
  if (result === null) {
    return NextResponse.json({ error: "Your session expired. Sign in again." }, { status: 401 });
  }
  return NextResponse.json(
    { success: true, revoked: result },
    { headers: { "Cache-Control": "no-store" } },
  );
}
