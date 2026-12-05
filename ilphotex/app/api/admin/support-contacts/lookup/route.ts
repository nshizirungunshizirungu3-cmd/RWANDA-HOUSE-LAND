import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { normalizePhone } from "@/lib/phone";
import { getPrisma } from "@/lib/prisma";
import type { WhatsAppRole } from "@/lib/whatsapp-types";

const publicIdPattern = /^(?:SEP\d{9,}|NPS\d{5,})$/i;

export async function GET(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: "Sign in to look up a helper." }, { status: 401 });
  }
  if (!(await hasAdminPermission(admin.id, "settings.manage"))) {
    return NextResponse.json(
      { error: "You do not have permission to configure Support." },
      { status: 403 },
    );
  }

  const publicId = request.nextUrl.searchParams.get("id")?.trim().toUpperCase() ?? "";
  if (!publicIdPattern.test(publicId) || publicId === "NPS0000") {
    return NextResponse.json({ error: "Enter a valid helper public ID." }, { status: 400 });
  }

  const prisma = getPrisma();
  const [adminContact, agent, user] = await Promise.all([
    prisma.adminUser.findUnique({
      where: { publicId },
      select: {
        publicId: true,
        name: true,
        phone: true,
        email: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    }),
    prisma.agent.findUnique({
      where: { publicId },
      select: { publicId: true, name: true, phone: true, status: true, isActive: true },
    }),
    prisma.marketplaceUser.findUnique({
      where: { publicId },
      select: {
        publicId: true,
        name: true,
        phone: true,
        role: true,
        sellerStatus: true,
        isActive: true,
      },
    }),
  ]);

  let helper:
    | { publicId: string; name: string; phone: string | null; role: WhatsAppRole }
    | undefined;
  if (adminContact) {
    helper = { ...adminContact, role: "ADMIN" };
  } else if (agent?.status === "APPROVED" && agent.isActive) {
    helper = { ...agent, role: "AGENT" };
  } else if (
    user?.isActive &&
    (user.role === "CUSTOMER" ||
      (user.role === "SELLER" && user.sellerStatus === "APPROVED"))
  ) {
    helper = { ...user, role: user.role };
  }

  if (!helper) {
    return NextResponse.json(
      { error: "No active helper account was found with that public ID." },
      { status: 404 },
    );
  }
  const isConfiguredSuperAdmin =
    adminContact?.publicId === helper.publicId &&
    (adminContact.roles.some(({ role }) => role.name === "SUPER_ADMIN") ||
      adminContact.email.toLowerCase() ===
        process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase());
  const whatsappPhone =
    normalizePhone(helper.phone ?? "") ??
    (isConfiguredSuperAdmin
      ? normalizePhone(process.env.SUPER_ADMIN_PHONE ?? "")
      : null);

  return NextResponse.json(
    {
      helper: {
        publicId: helper.publicId,
        name: helper.name,
        role: helper.role,
        whatsappPhone: whatsappPhone ?? "",
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
