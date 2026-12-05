import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { normalizePhone } from "@/lib/phone";
import { getPrisma } from "@/lib/prisma";
import { getApprovedSellerAccount } from "@/lib/seller-dashboard-auth";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(request: NextRequest) {
  const seller = await getApprovedSellerAccount();
  if (!seller) return jsonError("Sign in with an approved Seller account.", 401);
  if (!isSameOriginMutation(request)) return jsonError("This profile update is not allowed.", 403);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid profile details.", 400);
  }
  if (!isRecord(body)) return jsonError("Enter valid profile details.", 400);
  const allowed = new Set(["name", "phone", "country", "province", "district", "sector", "cell", "village", "latitude", "longitude"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return jsonError("Email and verified identity fields must be changed through ILS support.", 400);
  const textFields = ["country", "province", "district", "sector", "cell", "village"] as const;
  const rawName = "name" in body ? body.name : undefined;
  const rawPhone = "phone" in body ? body.phone : undefined;
  if ((rawName !== undefined && typeof rawName !== "string") || (rawPhone !== undefined && typeof rawPhone !== "string")) {
    return jsonError("Check your name and phone number.", 400);
  }
  const name = typeof rawName === "string" ? rawName.trim() : undefined;
  const phoneInput = typeof rawPhone === "string" ? rawPhone.trim() : undefined;
  if ((name !== undefined && (name.length < 2 || name.length > 100)) || (phoneInput !== undefined && phoneInput.length > 32)) {
    return jsonError("Check your name and phone number.", 400);
  }
  const phone = phoneInput === undefined ? undefined : phoneInput ? normalizePhone(phoneInput) : null;
  if (phoneInput && !phone) return jsonError("Enter a valid phone number.", 400);
  const hasLatitude = "latitude" in body;
  const hasLongitude = "longitude" in body;
  if (hasLatitude !== hasLongitude) return jsonError("Enter both valid map coordinates or leave both blank.", 400);
  const data: Partial<Record<(typeof textFields)[number], string | null>> & {
    name?: string;
    phone?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } = {};
  if (name !== undefined) data.name = name;
  if (phone !== undefined) data.phone = phone;
  if (hasLatitude && hasLongitude) {
    const latitude = body.latitude;
    const longitude = body.longitude;
    if (latitude === null && longitude === null) {
      data.latitude = null;
      data.longitude = null;
    } else if (
      typeof latitude === "number" &&
      typeof longitude === "number" &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      data.latitude = latitude;
      data.longitude = longitude;
    } else {
      return jsonError("Enter both valid map coordinates or leave both blank.", 400);
    }
  }
  for (const field of textFields) {
    if (!(field in body)) continue;
    if (typeof body[field] !== "string") return jsonError("Address fields must be text.", 400);
    const value = body[field].trim();
    if (value.length > 100) return jsonError("Address fields cannot exceed 100 characters.", 400);
    data[field] = value || null;
  }
  if (Object.keys(data).length === 0) return jsonError("Choose at least one profile field to update.", 400);

  const prisma = getPrisma();
  const duplicatePhone = phone
    ? await prisma.marketplaceUser.findFirst({ where: { phone, id: { not: seller.id } }, select: { id: true } })
    : null;
  if (duplicatePhone) return jsonError("That phone number is already used by another account.", 409);
  await prisma.$transaction(async (transaction) => {
    await transaction.marketplaceUser.update({ where: { id: seller.id }, data });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: name ?? seller.name,
        action: "SELLER_PROFILE_UPDATED",
        resourceType: "MarketplaceUser",
        resourceId: seller.id,
        details: { actorRole: "Seller", changedFields: Object.keys(body) },
        ...getAuditRequestMetadata(request),
      },
    });
  });
  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
