import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const statuses = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ paymentId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "payments.manage"))) {
    return jsonError("You do not have permission to update payments.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This payment update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a valid payment status.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    typeof body.status !== "string" ||
    !statuses.some((status) => status === body.status)
  ) {
    return jsonError("Choose a valid payment status.", 400);
  }
  const nextStatus = body.status as (typeof statuses)[number];
  const reason =
    "reason" in body && typeof body.reason === "string"
      ? body.reason.trim()
      : "";
  if (
    (nextStatus === "FAILED" || nextStatus === "REFUNDED") &&
    (reason.length < 5 || reason.length > 500)
  ) {
    return jsonError("Enter a reason between 5 and 500 characters.", 400);
  }

  const { paymentId } = await context.params;
  const prisma = getPrisma();
  const updated = await prisma.$transaction(async (transaction) => {
    const payment = await transaction.payment.findUnique({
      where: { id: paymentId },
      select: { id: true, status: true },
    });
    if (!payment) return "NOT_FOUND";
    const allowed =
      payment.status === nextStatus ||
      (payment.status === "PENDING" &&
        (nextStatus === "COMPLETED" || nextStatus === "FAILED")) ||
      (payment.status === "FAILED" && nextStatus === "PENDING") ||
      (payment.status === "COMPLETED" && nextStatus === "REFUNDED");
    if (!allowed) return "CONFLICT";

    await transaction.payment.update({
      where: { id: payment.id },
      data: {
        status: nextStatus,
        paidAt: nextStatus === "COMPLETED" ? new Date() : null,
        notes: reason || undefined,
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "PAYMENT_STATUS_CHANGED",
        resourceType: "Payment",
        resourceId: payment.id,
        details: {
          from: payment.status,
          to: nextStatus,
          reason: reason || null,
        },
        ...getAuditRequestMetadata(request),
      },
    });
    return "UPDATED";
  });
  if (updated === "NOT_FOUND") return jsonError("Payment not found.", 404);
  if (updated === "CONFLICT") {
    return jsonError("This payment cannot move to that status.", 409);
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
