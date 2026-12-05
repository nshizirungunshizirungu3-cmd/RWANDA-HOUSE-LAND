import { NextRequest, NextResponse } from "next/server";
import { MARKETPLACE_SESSION_COOKIE } from "@/lib/account-auth";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { hashSessionToken } from "@/lib/admin-auth";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return NextResponse.json({ error: "Sign in with an approved Seller account." }, { status: 401 });
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "This session action is not allowed." }, { status: 403 });
  const currentToken = request.cookies.get(MARKETPLACE_SESSION_COOKIE)?.value;
  const currentTokenHash = currentToken && /^[\da-f]{64}$/i.test(currentToken) ? hashSessionToken(currentToken) : "";
  const { sessionId } = await context.params;
  const prisma = getPrisma();
  const target = await prisma.marketplaceUserSession.findFirst({
    where: { id: sessionId, userId: seller.id },
    select: { id: true, tokenHash: true },
  });
  if (!target) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  if (target.tokenHash === currentTokenHash) return NextResponse.json({ error: "Use Sign out to end your current session." }, { status: 400 });
  await prisma.$transaction(async (transaction) => {
    await transaction.marketplaceUserSession.delete({ where: { id: target.id } });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: seller.name,
        action: "SELLER_SESSION_REVOKED",
        resourceType: "MarketplaceUserSession",
        resourceId: target.id,
        details: { actorRole: "Seller" },
        ...getAuditRequestMetadata(request),
      },
    });
  });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
