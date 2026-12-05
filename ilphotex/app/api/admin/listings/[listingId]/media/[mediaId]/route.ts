import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ listingId: string; mediaId: string }>;
};

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function fileHeaders(fileName: string, mimeType: string, size: number, inline: boolean) {
  const fallbackName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    "Content-Length": String(size),
    "Content-Type": mimeType,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "listings.manage"))) {
    return jsonError("You do not have permission to view listing files.", 403);
  }

  const { listingId, mediaId } = await context.params;
  const media = await getPrisma().listingMedia.findFirst({
    where: { id: mediaId, listingId },
    select: { content: true, fileName: true, kind: true, mimeType: true, size: true },
  });
  if (!media) return jsonError("File not found.", 404);
  await getPrisma().adminAuditEvent.create({
    data: {
      adminId: admin.id,
      actorName: admin.name,
      action: "LISTING_MEDIA_DOWNLOADED",
      resourceType: "Listing",
      resourceId: listingId,
      details: { mediaId, kind: media.kind },
      ...getAuditRequestMetadata(request),
    },
  });

  return new Response(media.content, {
    headers: fileHeaders(
      media.fileName,
      media.mimeType,
      media.size,
      media.kind === "PHOTO",
    ),
  });
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext,
) {
  const admin = await getAdminSession();
  if (!admin) {
    return jsonError("Sign in as an administrator to continue.", 401);
  }
  if (!(await hasAdminPermission(admin.id, "listings.manage"))) {
    return jsonError("You do not have permission to manage listing files.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This delete request is not allowed.", 403);
  }

  const { listingId, mediaId } = await context.params;
  const prisma = getPrisma();
  const deleted = await prisma.$transaction(async (transaction) => {
    const media = await transaction.listingMedia.findFirst({
      where: { id: mediaId, listingId },
      select: { id: true, fileName: true, kind: true },
    });
    if (!media) return false;

    await transaction.listingMedia.delete({ where: { id: media.id } });
    await transaction.listingAuditLog.create({
      data: {
        listingId,
        adminId: admin.id,
        action: "MEDIA_DELETED",
        description: `Deleted ${media.kind === "PHOTO" ? "photo" : "property document"}: ${media.fileName}`,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "LISTING_MEDIA_DELETED",
        resourceType: "Listing",
        resourceId: listingId,
        details: { mediaId: media.id, kind: media.kind },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!deleted) return jsonError("File not found.", 404);

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
