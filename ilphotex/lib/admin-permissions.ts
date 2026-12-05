import { getPrisma } from "@/lib/prisma";

export type AdminPermissionKey =
  | "listings.manage"
  | "sellers.manage"
  | "agents.manage"
  | "customers.manage"
  | "kyc.review"
  | "payments.manage"
  | "messages.manage"
  | "reports.view"
  | "staff.manage"
  | "settings.manage"
  | "audit.view"
  | "monitoring.view";

export async function isSuperAdmin(adminId: string) {
  const admin = await getPrisma().adminUser.findUnique({
    where: { id: adminId },
    select: {
      email: true,
      roles: { select: { role: { select: { name: true } } } },
    },
  });
  if (!admin) return false;

  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  return (
    (superAdminEmail && admin.email.toLowerCase() === superAdminEmail) ||
    admin.roles.some(({ role }) => role.name === "SUPER_ADMIN")
  );
}

export async function hasAdminPermission(
  adminId: string,
  permission: AdminPermissionKey,
) {
  const admin = await getPrisma().adminUser.findUnique({
    where: { id: adminId },
    select: {
      email: true,
      roles: {
        select: {
          role: {
            select: {
              name: true,
              permissions: {
                select: { permission: { select: { key: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!admin) return false;

  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (superAdminEmail && admin.email.toLowerCase() === superAdminEmail) {
    return true;
  }
  const isSuperAdmin = admin.roles.some(
    ({ role }) => role.name === "SUPER_ADMIN",
  );
  if (permission === "settings.manage") return isSuperAdmin;
  return admin.roles.some(
    ({ role }) =>
      isSuperAdmin ||
      role.permissions.some(({ permission: item }) => item.key === permission),
  );
}
