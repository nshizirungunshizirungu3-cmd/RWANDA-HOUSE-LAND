import { NextRequest, NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ listingId: string; mediaId: string }> },
) {
  const seller = await getApprovedSellerAccount();
  if (!seller) {
    return NextResponse.json({ error: "Sign in with an approved Seller account." }, { status: 401 });
  }
  const { listingId, mediaId } = await context.params;
  const media = await getPrisma().listingMedia.findFirst({
    where: { id: mediaId, listingId, listing: { is: { sellerId: seller.id } } },
    select: { content: true, fileName: true, mimeType: true, size: true },
  });
  if (!media) {
    return NextResponse.json({ error: "File not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const fallbackName = media.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return new Response(media.content, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Disposition": `inline; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(media.fileName)}`,
      "Content-Length": String(media.size),
      "Content-Type": media.mimeType,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
