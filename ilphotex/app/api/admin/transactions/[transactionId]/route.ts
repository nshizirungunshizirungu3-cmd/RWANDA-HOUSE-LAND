import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

const nextStatuses = ["COMPLETED", "FAILED", "CANCELLED"] as const;
class TransactionConflictError extends Error {}

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function percentageAmount(amountValue: string, rateValue: string) {
  const [whole, fraction = ""] = amountValue.split(".");
  const [rateWhole, rateFraction = ""] = rateValue.split(".");
  const hundred = BigInt(100);
  const amountCents = BigInt(whole) * hundred + BigInt(fraction.padEnd(2, "0"));
  const rateBasisPoints =
    BigInt(rateWhole) * hundred + BigInt(rateFraction.padEnd(2, "0"));
  const cents = (amountCents * rateBasisPoints + BigInt(5000)) / BigInt(10000);
  return `${cents / hundred}.${String(cents % hundred).padStart(2, "0")}`;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ transactionId: string }> },
) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "payments.manage"))) {
    return jsonError("You do not have permission to update transactions.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This transaction update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Choose a valid transaction status.", 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("status" in body) ||
    typeof body.status !== "string" ||
    !nextStatuses.some((status) => status === body.status)
  ) {
    return jsonError("Choose a valid transaction status.", 400);
  }
  const nextStatus = body.status as (typeof nextStatuses)[number];
  const reason =
    "reason" in body && typeof body.reason === "string" ? body.reason.trim() : "";
  if (nextStatus !== "COMPLETED" && (reason.length < 5 || reason.length > 500)) {
    return jsonError("Enter a reason between 5 and 500 characters.", 400);
  }

  const { transactionId } = await context.params;
  const prisma = getPrisma();
  try {
    await prisma.$transaction(async (database) => {
      const current = await database.propertyTransaction.findUnique({
        where: { id: transactionId },
        select: {
          id: true,
          listingId: true,
          sellerId: true,
          agentId: true,
          customerId: true,
          transactionType: true,
          amount: true,
          commissionRate: true,
          commissionBasis: true,
          status: true,
          listing: { select: { status: true } },
        },
      });
      if (!current) throw new TransactionConflictError("missing");
      if (current.status !== "PENDING") {
        throw new TransactionConflictError("status");
      }

      let commissionAmount: string | null = null;
      if (nextStatus === "COMPLETED") {
        const newListingStatus =
          current.transactionType === "SALE" ? "SOLD" : "RENTED";
        const listingUpdate = await database.listing.updateMany({
          where: { id: current.listingId, status: "APPROVED" },
          data: { status: newListingStatus },
        });
        if (listingUpdate.count !== 1) {
          throw new TransactionConflictError("listing");
        }
        await database.listingStatusHistory.create({
          data: {
            listingId: current.listingId,
            adminId: admin.id,
            fromStatus: "APPROVED",
            toStatus: newListingStatus,
            reason: `Completed ${current.transactionType.toLowerCase()} transaction ${current.id}.`,
          },
        });

        const configured = await database.systemSetting.findMany({
          where: { key: { in: ["agent_commission_rate", "agent_commission_basis"] } },
          select: { key: true, value: true },
        });
        const commissionSettings = new Map(configured.map(({ key, value }) => [key, value]));
        const rate = commissionSettings.get("agent_commission_rate") ?? "";
        const basis = commissionSettings.get("agent_commission_basis") ?? "";
        if (current.agentId && rate && basis) {
          let commissionBase = current.amount.toString();
          if (basis === "amount_received") {
            const received = await database.payment.aggregate({
              where: { transactionId: current.id, status: "COMPLETED" },
              _sum: { amount: true },
            });
            commissionBase = (received._sum.amount ?? 0).toString();
          }
          commissionAmount = percentageAmount(commissionBase, rate);
          await database.agentCommission.create({
            data: {
              transactionId: current.id,
              agentId: current.agentId,
              rate,
              basis,
              amount: commissionAmount,
            },
          });
        }
      }

      await database.propertyTransaction.update({
        where: { id: current.id },
        data: {
          status: nextStatus,
          completionNotes: reason || undefined,
          completedAt: nextStatus === "COMPLETED" ? new Date() : null,
          completedByAdminId: nextStatus === "COMPLETED" ? admin.id : null,
          ...(commissionAmount
            ? {
                commissionRate: await database.systemSetting
                  .findUnique({ where: { key: "agent_commission_rate" }, select: { value: true } })
                  .then((setting) => setting?.value ?? null),
                commissionAmount,
                commissionBasis:
                  (await database.systemSetting.findUnique({
                    where: { key: "agent_commission_basis" },
                    select: { value: true },
                  }))?.value ?? null,
              }
            : {}),
        },
      });
      await database.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "PROPERTY_TRANSACTION_STATUS_CHANGED",
          resourceType: "PropertyTransaction",
          resourceId: current.id,
          details: {
            from: current.status,
            to: nextStatus,
            reason: reason || null,
            commissionAmount,
          },
          ...getAuditRequestMetadata(request),
        },
      });
    });
  } catch (error) {
    if (error instanceof TransactionConflictError) {
      return error.message === "missing"
        ? jsonError("Transaction not found.", 404)
        : jsonError("The listing or transaction changed; refresh and retry.", 409);
    }
    throw error;
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
