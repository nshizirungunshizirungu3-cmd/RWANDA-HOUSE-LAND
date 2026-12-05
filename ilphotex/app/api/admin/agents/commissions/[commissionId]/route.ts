import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ commissionId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "payments.manage"))) {
    return jsonError("You do not have permission to update commissions.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This commission update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter a payment reason or reference.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("paymentNote" in body) ||
    typeof body.paymentNote !== "string"
  ) {
    return jsonError("Enter a payment reason or reference.", 400);
  }
  const paymentNote = body.paymentNote.trim();
  if (paymentNote.length < 5 || paymentNote.length > 500) {
    return jsonError("Payment reason or reference must be 5–500 characters.", 400);
  }

  const { commissionId } = await context.params;
  const prisma = getPrisma();
  const result = await prisma.$transaction(async (transaction) => {
    const commission = await transaction.agentCommission.findUnique({
      where: { id: commissionId },
      select: { id: true, status: true, amount: true },
    });
    if (!commission) return "NOT_FOUND";
    if (commission.status !== "PENDING" && commission.status !== "APPROVED") {
      return "CONFLICT";
    }

    const updated = await transaction.agentCommission.updateMany({
      where: { id: commission.id, status: commission.status },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentNote,
      },
    });
    if (updated.count !== 1) return "CONFLICT";

    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "AGENT_COMMISSION_PAID",
        resourceType: "AgentCommission",
        resourceId: commission.id,
        details: {
          from: commission.status,
          to: "PAID",
          amount: commission.amount.toString(),
          paymentNote,
        },
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
    return "UPDATED";
  });

  if (result === "NOT_FOUND") return jsonError("Commission not found.", 404);
  if (result === "CONFLICT") {
    return jsonError("This commission is no longer awaiting payment.", 409);
  }
  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
