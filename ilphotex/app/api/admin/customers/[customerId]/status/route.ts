import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isStatusUpdate(value: unknown): value is { isActive: boolean } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "isActive" in value &&
    typeof value.isActive === "boolean"
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ customerId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "customers.manage"))) {
    return jsonError("You do not have permission to manage customers.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This customer status update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Choose whether the customer account is active.", 400);
  }
  if (!isStatusUpdate(body)) {
    return jsonError("Choose a valid customer account status.", 400);
  }
  const nextStatus = body.isActive;

  const { customerId } = await context.params;
  const prisma = getPrisma();
  const result = await prisma.$transaction(async (transaction) => {
    const customer = await transaction.marketplaceUser.findFirst({
      where: { id: customerId, role: "CUSTOMER" },
      select: {
        id: true,
        isActive: true,
        country: true,
        province: true,
        district: true,
        sector: true,
        cell: true,
        village: true,
      },
    });
    if (!customer) return "NOT_FOUND";
    if (customer.isActive === nextStatus) return "UNCHANGED";

    const updated = await transaction.marketplaceUser.updateMany({
      where: { id: customer.id, role: "CUSTOMER", isActive: customer.isActive },
      data: { isActive: nextStatus },
    });
    if (updated.count !== 1) return "CONFLICT";
    if (!nextStatus) {
      await transaction.marketplaceUserSession.deleteMany({
        where: { userId: customer.id },
      });
    }
    await transaction.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "CUSTOMER_STATUS_CHANGED",
        resourceType: "customer",
        resourceId: customer.id,
        details: {
          from: customer.isActive ? "ACTIVE" : "INACTIVE",
          to: nextStatus ? "ACTIVE" : "INACTIVE",
          location: {
            country: customer.country,
            province: customer.province,
            district: customer.district,
            sector: customer.sector,
            cell: customer.cell,
            village: customer.village,
          },
        },
        ...getAuditRequestMetadata(request),
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
    return "UPDATED";
  });

  if (result === "NOT_FOUND") return jsonError("Customer not found.", 404);
  if (result === "CONFLICT") {
    return jsonError("The customer account changed. Refresh and retry.", 409);
  }
  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
