import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "../lib/password";
import { normalizePhone } from "../lib/phone";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const name = process.env.SUPER_ADMIN_NAME?.trim() || "Super Admin";
  const phoneValue = process.env.SUPER_ADMIN_PHONE?.trim();
  const phone = phoneValue ? normalizePhone(phoneValue) : null;

  if (!connectionString) {
    throw new Error("Set DATABASE_URL before seeding the super-admin account.");
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set SUPER_ADMIN_EMAIL to a valid email address.");
  }
  if (!password || password.length < 12 || password.length > 1024) {
    throw new Error(
      "Set SUPER_ADMIN_PASSWORD to a password between 12 and 1024 characters.",
    );
  }
  if (phoneValue && !phone) {
    throw new Error("Set SUPER_ADMIN_PHONE to a valid international or Rwanda phone number.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    const passwordHash = await hashPassword(password);
    const superAdmin = await prisma.adminUser.upsert({
      where: { email },
      create: {
        email,
        name,
        passwordHash,
        ...(phone ? { phone } : {}),
      },
      update: {
        name,
        passwordHash,
        ...(phone ? { phone } : {}),
      },
    });

    const superAdminRole = await prisma.adminRole.upsert({
      where: { name: "SUPER_ADMIN" },
      create: {
        name: "SUPER_ADMIN",
        description: "Full access to all ILS admin modules.",
        isSystem: true,
      },
      update: { description: "Full access to all ILS admin modules.", isSystem: true },
    });
    const permissions = [
      ["listings.manage", "Review and update property listings."],
      ["sellers.manage", "Review sellers and manage assignments."],
      ["agents.manage", "Review agents and manage assignments."],
      ["customers.manage", "Review customer records."],
      ["kyc.review", "Review identity verification records."],
      ["payments.manage", "Manage recorded payments and transactions."],
      ["messages.manage", "Manage support conversations."],
      ["reports.view", "View operational and revenue reports."],
      ["staff.manage", "Manage admin accounts and roles."],
      ["settings.manage", "Update ILS business settings."],
      ["audit.view", "View audit and security events."],
    ] as const;
    for (const [key, description] of permissions) {
      const permission = await prisma.adminPermission.upsert({
        where: { key },
        create: { key, description },
        update: { description },
      });
      await prisma.adminRolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: superAdminRole.id,
            permissionId: permission.id,
          },
        },
        create: { roleId: superAdminRole.id, permissionId: permission.id },
        update: {},
      });
    }
    await prisma.adminRoleAssignment.upsert({
      where: {
        adminId_roleId: {
          adminId: superAdmin.id,
          roleId: superAdminRole.id,
        },
      },
      create: { adminId: superAdmin.id, roleId: superAdminRole.id },
      update: {},
    });

    const defaultSettings = [
      ["platform_fee_rate", "2.5"],
      ["listing_sale_fee_rwf", "500"],
      ["listing_rental_fee_rwf", "300"],
      ["agent_commission_rate", "0.2"],
      ["agent_commission_basis", "sale_or_full_rent_contract"],
      ["payment_provider", "manual"],
      ["admin_mfa_enabled", "false"],
    ] as const;
    for (const [key, value] of defaultSettings) {
      await prisma.systemSetting.upsert({
        where: { key },
        create: { key, value, updatedByAdminId: superAdmin.id },
        update: {},
      });
    }
    console.log("Super-admin account seeded.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Unable to seed the super-admin account.", error);
  process.exitCode = 1;
});
