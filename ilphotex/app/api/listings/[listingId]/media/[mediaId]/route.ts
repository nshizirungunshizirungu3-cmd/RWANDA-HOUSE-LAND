import { NextRequest, NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ listingId: string; mediaId: string }> },
) {
  const { listingId, mediaId } = await context.params;
  const media = await getPrisma().listingMedia.findFirst({
    where: {
      id: mediaId,
      listingId,
      kind: "PHOTO",
      listing: { is: { status: "APPROVED" } },
    },
    select: { content: true, fileName: true, mimeType: true, size: true },
  });
  if (!media) {
    return NextResponse.json(
      { error: "Photo not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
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
