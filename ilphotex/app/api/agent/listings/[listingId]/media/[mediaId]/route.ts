import { NextRequest, NextResponse } from "next/server";
import { getApprovedAgentAccount } from "@/lib/agent-dashboard-auth";
import { safeListingFileName } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ listingId: string; mediaId: string }> },
) {
  const agent = await getApprovedAgentAccount();
  if (!agent) return jsonError("Sign in with an approved Agent account.", 401);
  const { listingId, mediaId } = await context.params;
  const activeSellerAssignments = await getPrisma().sellerAgentAssignment.findMany({
    where: { agentId: agent.id, status: "ACTIVE" },
    select: { sellerId: true },
  });
  const media = await getPrisma().listingMedia.findFirst({
    where: {
      id: mediaId,
      listingId,
      listing: {
        is: {
          OR: [
            { assignedAgentId: agent.id },
            {
              sellerId: {
                in: activeSellerAssignments.map((item) => item.sellerId),
              },
            },
          ],
        },
      },
    },
    select: {
      content: true,
      fileName: true,
      mimeType: true,
      size: true,
      kind: true,
    },
  });
  if (!media) return jsonError("Listing file not found.", 404);

  const fileName = safeListingFileName(media.fileName, media.mimeType);
  return new Response(media.content, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Disposition": `${media.kind === "PHOTO" ? "inline" : "attachment"}; filename="${fileName}"`,
      "Content-Length": String(media.size),
      "Content-Type": media.mimeType,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
