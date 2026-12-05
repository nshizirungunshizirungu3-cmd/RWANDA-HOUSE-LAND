import { NextRequest, NextResponse } from "next/server";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";
import { getSignedInCustomer } from "@/lib/customer-support-auth";

const fields = [
  "name",
  "email",
  "phone",
  "country",
  "province",
  "district",
  "sector",
  "cell",
  "village",
] as const;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(request: NextRequest) {
  const customer = await getSignedInCustomer();
  if (!customer) return jsonError("Sign in with a Customer account.", 401);
  if (!isSameOriginMutation(request)) {
    return jsonError("This profile update is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid profile information.", 400);
  }
  if (
    !isRecord(body) ||
    !Object.keys(body).length ||
    Object.keys(body).some((key) => !fields.includes(key as (typeof fields)[number])) ||
    Object.values(body).some((value) => typeof value !== "string")
  ) {
    return jsonError("Enter valid profile information.", 400);
  }

  const value = (key: (typeof fields)[number]) =>
    typeof body[key] === "string" ? body[key].trim() : undefined;
  const name = value("name");
  const email = value("email")?.toLowerCase();
  const phone = value("phone");
  if (
    (name !== undefined && (name.length < 2 || name.length > 100)) ||
    (email !== undefined && email !== "" && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
    (phone !== undefined && phone.length > 32) ||
    fields.slice(3).some((field) => (value(field)?.length ?? 0) > 100)
  ) {
    return jsonError("Check the name, email, phone, and location fields.", 400);
  }

  const prisma = getPrisma();
  const currentContact = await prisma.marketplaceUser.findUnique({
    where: { id: customer.id },
    select: { email: true, phone: true },
  });
  if (!currentContact) return jsonError("Customer account not found.", 404);
  const nextEmail = email !== undefined ? email || null : currentContact.email;
  const nextPhone = phone !== undefined ? phone || null : currentContact.phone;
  if (!nextEmail && !nextPhone) {
    return jsonError("Keep at least one email address or phone number on your account.", 400);
  }
  const duplicate =
    email || phone
      ? await prisma.marketplaceUser.findFirst({
          where: {
            id: { not: customer.id },
            OR: [
              ...(email ? [{ email }] : []),
              ...(phone ? [{ phone }] : []),
            ],
          },
          select: { email: true, phone: true },
        })
      : null;
  if (duplicate) {
    return jsonError(
      duplicate.email === email
        ? "That email address is already linked to another account."
        : "That phone number is already linked to another account.",
      409,
    );
  }

  const data = {
    ...(name !== undefined ? { name } : {}),
    ...(email !== undefined ? { email: email || null } : {}),
    ...(phone !== undefined ? { phone: phone || null } : {}),
    ...(value("country") !== undefined ? { country: value("country") || null } : {}),
    ...(value("province") !== undefined ? { province: value("province") || null } : {}),
    ...(value("district") !== undefined ? { district: value("district") || null } : {}),
    ...(value("sector") !== undefined ? { sector: value("sector") || null } : {}),
    ...(value("cell") !== undefined ? { cell: value("cell") || null } : {}),
    ...(value("village") !== undefined ? { village: value("village") || null } : {}),
  };
  await prisma.$transaction(async (transaction) => {
    await transaction.marketplaceUser.update({
      where: { id: customer.id },
      data,
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: customer.name,
        action: "CUSTOMER_PROFILE_UPDATED",
        resourceType: "customer",
        resourceId: customer.id,
        details: { actorRole: "Customer", updatedFields: Object.keys(data) },
        ...getAuditRequestMetadata(request),
      },
    });
  });

  return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
}
