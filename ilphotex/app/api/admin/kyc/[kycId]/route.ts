import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const statuses = ["PENDING", "VERIFIED", "REJECTED", "BLOCKED"] as const;
type KycStatusChoice = (typeof statuses)[number];

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ kycId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "kyc.review"))) {
    return jsonError("You do not have permission to review KYC records.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This review request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a valid KYC review.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    typeof body.status !== "string" ||
    !statuses.some((status) => status === body.status)
  ) {
    return jsonError("Choose a valid KYC status.", 400);
  }
  const status = body.status as KycStatusChoice;
  const notes =
    "notes" in body && typeof body.notes === "string" ? body.notes.trim() : "";
  if (notes.length > 500) {
    return jsonError("Review notes must be 500 characters or fewer.", 400);
  }

  const { kycId } = await context.params;
  const prisma = getPrisma();
  const changed = await prisma.$transaction(async (transaction) => {
    const current = await transaction.kycRecord.findUnique({
      where: { id: kycId },
      select: { id: true, status: true },
    });
    if (!current) return "NOT_FOUND";
    if (
      (status === "REJECTED" ||
        status === "BLOCKED" ||
        current.status === "BLOCKED") &&
      notes.length < 5
    ) {
      return "REASON_REQUIRED";
    }
    await transaction.kycRecord.update({
      where: { id: current.id },
      data: {
        status,
        reviewerNotes: notes || null,
        reviewedByAdminId: admin.id,
        reviewedAt: new Date(),
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "KYC_STATUS_CHANGED",
        resourceType: "KycRecord",
        resourceId: kycId,
        details: { from: current.status, to: status, reason: notes || null },
        ...getAuditRequestMetadata(request),
      },
    });
    return "UPDATED";
  });
  if (changed === "NOT_FOUND") return jsonError("KYC record not found.", 404);
  if (changed === "REASON_REQUIRED") {
    return jsonError(
      "A reason of at least 5 characters is required for rejection, blocking, or reopening.",
      400,
    );
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ kycId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "kyc.review"))) {
    return jsonError("You do not have permission to delete KYC records.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This deletion request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Confirm the legal basis before deleting this record.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("legalBasis" in body) ||
    typeof body.legalBasis !== "string" ||
    !("confirmLegalBasis" in body) ||
    body.confirmLegalBasis !== true
  ) {
    return jsonError("Confirm the legal basis before deleting this record.", 400);
  }
  const legalBasis = body.legalBasis.trim();
  if (legalBasis.length < 10 || legalBasis.length > 500) {
    return jsonError(
      "Enter a legal basis between 10 and 500 characters.",
      400,
    );
  }

  const { kycId } = await context.params;
  const deleted = await getPrisma().$transaction(async (transaction) => {
    const documentCount = await transaction.kycDocument.count({
      where: { kycRecordId: kycId },
    });
    const result = await transaction.kycRecord.deleteMany({
      where: { id: kycId },
    });
    if (result.count !== 1) return false;

    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "KYC_RECORD_DELETED",
        resourceType: "KycRecord",
        resourceId: kycId,
        details: { legalBasis, documentCount },
        ...getAuditRequestMetadata(request),
      },
    });
    return true;
  });
  if (!deleted) return jsonError("KYC record not found.", 404);

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
