import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/password";
import { normalizePhone } from "@/lib/phone";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission, isSuperAdmin } from "@/lib/admin-permissions";
import { getAuditRequestMetadata } from "@/lib/admin-audit";
import { isSameOriginMutation } from "@/lib/listing-media";
import { getPrisma } from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return jsonError("Sign in as an administrator to continue.", 401);
  if (!(await hasAdminPermission(admin.id, "staff.manage"))) {
    return jsonError("You do not have permission to manage staff access.", 403);
  }
  if (!isSameOriginMutation(request)) {
    return jsonError("This staff access request is not allowed.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Enter valid staff access details.", 400);
  }
  if (!isRecord(body) || typeof body.action !== "string") {
    return jsonError("Enter valid staff access details.", 400);
  }

  const prisma = getPrisma();
  const requireSuperAdmin = async () =>
    (await isSuperAdmin(admin.id))
      ? null
      : jsonError("Only a Super Admin can perform this staff management action.", 403);

  if (body.action === "create_admin") {
    const denied = await requireSuperAdmin();
    if (denied) return denied;

    const passwordSettings = await prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "admin_password_min_length",
            "admin_password_require_uppercase",
            "admin_password_require_number",
          ],
        },
      },
      select: { key: true, value: true },
    });
    const passwordPolicy = new Map(
      passwordSettings.map(({ key, value }) => [key, value]),
    );
    const minimumPasswordLength = Math.max(
      12,
      Math.min(128, Number(passwordPolicy.get("admin_password_min_length")) || 12),
    );
    const requiresUppercase =
      passwordPolicy.get("admin_password_require_uppercase") === "true";
    const requiresNumber =
      passwordPolicy.get("admin_password_require_number") === "true";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const phoneInput = typeof body.phone === "string" ? body.phone.trim() : "";
    const phone = phoneInput ? normalizePhone(phoneInput) : null;
    const roleIds = body.roleIds;
    if (
      name.length < 2 ||
      name.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      password.length < minimumPasswordLength ||
      password.length > 128 ||
      (requiresUppercase && !/[A-Z]/.test(password)) ||
      (requiresNumber && !/\d/.test(password)) ||
      (phoneInput && !phone) ||
      !Array.isArray(roleIds) ||
      roleIds.length === 0 ||
      !roleIds.every((id) => typeof id === "string") ||
      new Set(roleIds).size !== roleIds.length
    ) {
      return jsonError(
        `Enter a valid name, email, optional phone, password of at least ${minimumPasswordLength} characters${requiresUppercase ? " with an uppercase letter" : ""}${requiresNumber ? " with a number" : ""}, and one or more roles.`,
        400,
      );
    }

    const roles = await prisma.adminRole.findMany({
      where: { id: { in: roleIds } },
      select: {
        id: true,
        name: true,
        isSystem: true,
        permissions: { select: { permission: { select: { key: true } } } },
      },
    });
    if (
      roles.length !== roleIds.length ||
      roles.some(
        (role) =>
          role.isSystem ||
          role.permissions.some(
            ({ permission }) => permission.key === "settings.manage",
          ),
      )
    ) {
      return jsonError("Choose valid custom roles without system settings access.", 400);
    }

    const identityFilters = [
      { email },
      ...(phone ? [{ phone }] : []),
    ];
    const [existingMarketplaceAccount, existingAgent] = await Promise.all([
      prisma.marketplaceUser.findFirst({
        where: { OR: identityFilters },
        select: { id: true },
      }),
      prisma.agent.findFirst({
        where: { OR: identityFilters },
        select: { id: true },
      }),
    ]);
    if (existingMarketplaceAccount || existingAgent) {
      return jsonError(
        "That email or phone is already used by another ILS account.",
        409,
      );
    }

    const passwordHash = await hashPassword(password);
    try {
      const created = await prisma.$transaction(async (database) => {
        const account = await database.adminUser.create({
          data: { name, email, phone, passwordHash },
          select: { id: true },
        });
        await database.adminRoleAssignment.createMany({
          data: roles.map(({ id: roleId }) => ({
            adminId: account.id,
            roleId,
          })),
        });
        await database.adminAuditEvent.create({
          data: {
            adminId: admin.id,
            actorName: admin.name,
            action: "ADMIN_ACCOUNT_CREATED",
            resourceType: "AdminUser",
            resourceId: account.id,
            details: { email, roleNames: roles.map(({ name: roleName }) => roleName) },
            ...getAuditRequestMetadata(request),
          },
        });
        return account;
      });
      return NextResponse.json(
        { success: true, adminId: created.id },
        { status: 201, headers: { "Cache-Control": "no-store" } },
      );
    } catch (error: unknown) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        return jsonError("An admin account already uses this email or phone.", 409);
      }
      throw error;
    }
  }

  if (body.action === "create_role") {
    const denied = await requireSuperAdmin();
    if (denied) return denied;
    const name = typeof body.name === "string" ? body.name.trim().toUpperCase() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    if (!/^[A-Z][A-Z0-9_]{2,39}$/.test(name) || description.length > 200) {
      return jsonError("Use a role name of 3–40 letters, numbers, or underscores.", 400);
    }
    const role = await prisma.adminRole.create({
      data: { name, description: description || null },
      select: { id: true },
    }).catch((error: unknown) => {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        return null;
      }
      throw error;
    });
    if (!role) return jsonError("That role name is already in use.", 409);
    await prisma.adminAuditEvent.create({
      data: {
        adminId: admin.id,
        actorName: admin.name,
        action: "ADMIN_ROLE_CREATED",
        resourceType: "AdminRole",
        resourceId: role.id,
        details: { name, description: description || null },
        ...getAuditRequestMetadata(request),
      },
    });
    return NextResponse.json(
      { success: true },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "update_role") {
    const denied = await requireSuperAdmin();
    if (denied) return denied;
    const roleId = typeof body.roleId === "string" ? body.roleId : "";
    const permissionKeys = body.permissionKeys;
    if (
      !roleId ||
      !Array.isArray(permissionKeys) ||
      !permissionKeys.every((key) => typeof key === "string") ||
      new Set(permissionKeys).size !== permissionKeys.length
    ) {
      return jsonError("Choose a valid role and permissions.", 400);
    }
    if (permissionKeys.includes("settings.manage")) {
      return jsonError("System settings access is reserved for Super Admins.", 403);
    }
    const role = await prisma.adminRole.findUnique({
      where: { id: roleId },
      select: { id: true, name: true, isSystem: true },
    });
    if (!role) return jsonError("Role not found.", 404);
    if (role.isSystem) {
      return jsonError("Built-in system roles cannot be changed here.", 409);
    }
    const permissions = await prisma.adminPermission.findMany({
      where: { key: { in: permissionKeys } },
      select: { id: true, key: true },
    });
    if (permissions.length !== permissionKeys.length) {
      return jsonError("One or more selected permissions are not available.", 400);
    }
    await prisma.$transaction(async (database) => {
      await database.adminRolePermission.deleteMany({ where: { roleId } });
      if (permissions.length) {
        await database.adminRolePermission.createMany({
          data: permissions.map(({ id }) => ({ roleId, permissionId: id })),
        });
      }
      await database.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "ADMIN_ROLE_PERMISSIONS_UPDATED",
          resourceType: "AdminRole",
          resourceId: role.id,
          details: { role: role.name, permissionKeys },
          ...getAuditRequestMetadata(request),
        },
      });
    });
    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "assign_roles") {
    const denied = await requireSuperAdmin();
    if (denied) return denied;
    const adminId = typeof body.adminId === "string" ? body.adminId : "";
    const roleIds = body.roleIds;
    if (
      !adminId ||
      adminId === admin.id ||
      !Array.isArray(roleIds) ||
      !roleIds.every((id) => typeof id === "string") ||
      new Set(roleIds).size !== roleIds.length
    ) {
      return jsonError("Choose another admin and valid roles.", 400);
    }
    const [target, roles] = await Promise.all([
      prisma.adminUser.findUnique({
        where: { id: adminId },
        select: {
          id: true,
          roles: { select: { role: { select: { isSystem: true, name: true } } } },
        },
      }),
      prisma.adminRole.findMany({
        where: { id: { in: roleIds } },
        select: {
          id: true,
          name: true,
          isSystem: true,
          permissions: { select: { permission: { select: { key: true } } } },
        },
      }),
    ]);
    if (!target) return jsonError("Admin account not found.", 404);
    if (target.roles.some(({ role }) => role.isSystem)) {
      return jsonError("Built-in system admin assignments cannot be changed here.", 409);
    }
    if (roles.length !== roleIds.length || roles.some((role) => role.isSystem)) {
      return jsonError("Only custom roles can be assigned here.", 400);
    }
    const hasSystemSettingsAccess = roles.some((role) =>
      role.permissions.some(
        ({ permission }) => permission.key === "settings.manage",
      ),
    );
    if (hasSystemSettingsAccess) {
      return jsonError("System settings access is reserved for Super Admins.", 403);
    }
    await prisma.$transaction(async (database) => {
      await database.adminRoleAssignment.deleteMany({ where: { adminId } });
      if (roles.length) {
        await database.adminRoleAssignment.createMany({
          data: roles.map(({ id: roleId }) => ({ adminId, roleId })),
        });
      }
      await database.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "ADMIN_ROLES_ASSIGNED",
          resourceType: "AdminUser",
          resourceId: adminId,
          details: { roleNames: roles.map(({ name }) => name) },
          ...getAuditRequestMetadata(request),
        },
      });
    });
    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "revoke_session") {
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId : "";
    if (!sessionId) return jsonError("Choose a valid login session.", 400);

    const session = await prisma.adminSession.findUnique({
      where: { id: sessionId },
      select: { id: true, adminId: true, expiresAt: true },
    });
    if (!session) return jsonError("Login session not found.", 404);
    if (session.adminId === admin.id) {
      return jsonError("You cannot revoke your own active session here.", 409);
    }
    if (session.expiresAt <= new Date()) {
      return jsonError("This login session has already expired.", 409);
    }
    await prisma.$transaction(async (database) => {
      await database.adminSession.delete({ where: { id: session.id } });
      await database.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "ADMIN_SESSION_REVOKED",
          resourceType: "AdminSession",
          resourceId: session.id,
          details: { targetAdminId: session.adminId },
          ...getAuditRequestMetadata(request),
        },
      });
    });
    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return jsonError("Choose a supported staff access action.", 400);
}
