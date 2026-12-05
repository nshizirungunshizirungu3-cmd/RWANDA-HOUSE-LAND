import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { getPrisma } from "@/lib/prisma";

export async function GET(
  request: NextRequest,
  context: {
    params: Promise<{ kycId: string; documentId: string }>;
  },
) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Sign in as an administrator to continue." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!(await hasAdminPermission(admin.id, "kyc.review"))) {
    return NextResponse.json(
      { error: "You do not have permission to view KYC documents." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { kycId, documentId } = await context.params;
  const document = await getPrisma().kycDocument.findFirst({
    where: { id: documentId, kycRecordId: kycId },
    select: { content: true, fileName: true, mimeType: true, size: true },
  });
  if (!document) {
    return NextResponse.json(
      { error: "Document not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  await getPrisma().adminAuditEvent.create({
    data: {
      adminId: admin.id,
      actorName: admin.name,
      action: "KYC_DOCUMENT_DOWNLOADED",
      resourceType: "KycDocument",
      resourceId: documentId,
      details: { kycId },
      ...getAuditRequestMetadata(request),
    },
  });

  const fallbackName = document.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return new Response(document.content, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Disposition": `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
      "Content-Length": String(document.size),
      "Content-Type": document.mimeType,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
