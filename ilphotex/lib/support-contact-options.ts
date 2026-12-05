import { getPrisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";
import { parseSupportContactOptions } from "@/lib/support-contact-types";
import type { WhatsAppRole } from "@/lib/whatsapp-types";

export {
  defaultSupportContactOptions,
  parseSupportContactOptions,
  type SupportContactOption,
} from "@/lib/support-contact-types";

export async function getSupportContactOptionsForRole(role: WhatsAppRole) {
  const prisma = getPrisma();
  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const findSuperAdmin = async () => {
    const configuredAdmin = superAdminEmail
      ? await prisma.adminUser.findUnique({
          where: { email: superAdminEmail },
          select: { publicId: true, name: true, phone: true },
        })
      : null;
    return (
      configuredAdmin ??
      prisma.adminUser.findFirst({
        where: { roles: { some: { role: { name: "SUPER_ADMIN" } } } },
        orderBy: { createdAt: "asc" },
        select: { publicId: true, name: true, phone: true },
      })
    );
  };
  const [setting, superAdmin] = await Promise.all([
    prisma.systemSetting.findUnique({
      where: { key: "support_contact_options" },
      select: { value: true },
    }),
    findSuperAdmin(),
  ]);
  const options = parseSupportContactOptions(setting?.value);
  const fallback = options[0]!;
  fallback.helperPublicId = superAdmin?.publicId ?? "";
  fallback.helperName = superAdmin?.name ?? "Super Admin";
  fallback.whatsappPhone =
    normalizePhone(superAdmin?.phone ?? "") ??
    normalizePhone(process.env.SUPER_ADMIN_PHONE ?? "") ??
    "";
  return options.filter((option) => option.roles.includes(role));
}
