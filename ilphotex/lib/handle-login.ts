import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  hashSessionToken,
} from "@/lib/admin-auth";
import {
  ADMIN_MFA_CHALLENGE_COOKIE,
  ADMIN_MFA_CHALLENGE_TTL_SECONDS,
  decryptMfaSecret,
  getMfaEncryptionKey,
} from "@/lib/admin-mfa";
import {
  AGENT_MFA_CHALLENGE_COOKIE,
  AGENT_MFA_CHALLENGE_TTL_SECONDS,
  decryptAgentMfaSecret,
  getAgentMfaEncryptionKey,
} from "@/lib/agent-mfa";
import {
  AGENT_SESSION_COOKIE,
  MARKETPLACE_SESSION_COOKIE,
} from "@/lib/account-auth";
import { consumeHumanCheckChallenge } from "@/lib/human-check";
import { normalizePhone } from "@/lib/phone";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import {
  getAuditRequestMetadata,
  maskLoginIdentifier,
} from "@/lib/admin-audit";

const dummyPasswordHash = hashPassword(randomBytes(32).toString("hex"));

function jsonResponse(
  body: { error: string; code?: string },
  status: number,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function handleLogin(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Enter your login details." }, 400);
  }

  if (!isRecord(body)) {
    return jsonResponse({ error: "Enter your login details." }, 400);
  }

  const { method, identifier, password, challengeId, answer } = body;
  if (
    (method !== "email" && method !== "phone") ||
    typeof identifier !== "string" ||
    identifier.length > 254 ||
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 1024 ||
    typeof challengeId !== "string" ||
    typeof answer !== "string"
  ) {
    return jsonResponse({ error: "Enter your login details." }, 400);
  }

  const normalizedIdentifier =
    method === "email"
      ? identifier.trim().toLowerCase()
      : normalizePhone(identifier);

  if (
    !normalizedIdentifier ||
    (method === "email" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedIdentifier))
  ) {
    return jsonResponse({ error: "Enter a valid email or phone number." }, 400);
  }

  const verified = await consumeHumanCheckChallenge(challengeId, answer);
  if (!verified) {
    return jsonResponse(
      { error: "Verification failed. Try another question.", code: "HUMAN_CHECK_FAILED" },
      400,
    );
  }

  const prisma = getPrisma();
  const where = method === "email"
    ? { email: normalizedIdentifier }
    : { phone: normalizedIdentifier };
  const [admin, marketplaceUser, agent] = await Promise.all([
    prisma.adminUser.findUnique({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        mfaSecretEncrypted: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    }),
    prisma.marketplaceUser.findUnique({
      where,
      select: {
        id: true,
        name: true,
        passwordHash: true,
        role: true,
        isActive: true,
      },
    }),
    prisma.agent.findUnique({
      where,
      select: {
        id: true,
        name: true,
        passwordHash: true,
        mfaSecretEncrypted: true,
        status: true,
        country: true,
        province: true,
        district: true,
        sector: true,
        cell: true,
        village: true,
      },
    }),
  ]);
  const accountCount = Number(Boolean(admin)) +
    Number(Boolean(marketplaceUser)) +
    Number(Boolean(agent));
  const passwordHash =
    accountCount === 1
      ? admin?.passwordHash ??
        marketplaceUser?.passwordHash ??
        agent?.passwordHash ??
        null
      : null;
  const storedHash = passwordHash ?? (await dummyPasswordHash);
  const validPassword = await verifyPassword(password, storedHash);
  const auditMetadata = getAuditRequestMetadata(request);
  const accountRole =
    admin ? "Admin" : agent ? "Agent" : marketplaceUser?.role ?? "Unknown";
  const displayAccountRole =
    accountRole === "SELLER"
      ? "Seller"
      : accountRole === "CUSTOMER"
        ? "Customer"
        : accountRole;
  const adminIsSuperAdmin = Boolean(
    admin &&
      (admin.roles.some(({ role }) => role.name === "SUPER_ADMIN") ||
        admin.email.toLowerCase() ===
          process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase()),
  );
  const logFailedLogin = async (reason: string) => {
    const knownAccount = accountCount === 1;
    await prisma.adminAuditEvent.create({
      data: {
        adminId: knownAccount ? admin?.id ?? null : null,
        actorName: knownAccount
          ? admin?.name ?? marketplaceUser?.name ?? agent?.name ?? "Unknown account"
          : "Unknown account",
        action: knownAccount
          ? `${accountRole.toUpperCase()}_LOGIN_FAILED`
          : "LOGIN_FAILED",
        resourceType: knownAccount
          ? admin
            ? "AdminUser"
            : agent
              ? "agent"
              : marketplaceUser?.role.toLowerCase() ?? "Authentication"
          : "Authentication",
        resourceId: knownAccount
          ? admin?.id ?? marketplaceUser?.id ?? agent?.id ?? null
          : null,
        details: {
          actorRole: knownAccount
            ? adminIsSuperAdmin
              ? "Super Admin"
              : displayAccountRole
            : "Unknown",
          loginMethod: method,
          attemptedIdentifier: maskLoginIdentifier(normalizedIdentifier, method),
          reason,
        },
        ...auditMetadata,
      },
    });
  };

  if (accountCount !== 1 || !passwordHash || !validPassword) {
    await logFailedLogin("INVALID_CREDENTIALS");
    return jsonResponse({ error: "Email/phone or password is incorrect." }, 401);
  }

  if (agent && agent.status === "SUSPENDED") {
    await logFailedLogin("ACCOUNT_SUSPENDED");
    return jsonResponse(
      { error: "This agent account is suspended." },
      403,
    );
  }
  if (marketplaceUser && !marketplaceUser.isActive) {
    await logFailedLogin("ACCOUNT_INACTIVE");
    return jsonResponse(
      { error: "This account is inactive. Contact ILS support for assistance." },
      403,
    );
  }

  if (admin) {
    const mfaSetting = await prisma.systemSetting.findUnique({
      where: { key: "admin_mfa_enabled" },
      select: { value: true },
    });
    if (mfaSetting?.value === "true") {
      if (!getMfaEncryptionKey()) {
        return jsonResponse(
          {
            error:
              "Administrator MFA is active but encryption is not configured. Contact the system administrator.",
          },
          503,
        );
      }
      if (admin.mfaSecretEncrypted) {
        try {
          decryptMfaSecret(admin.mfaSecretEncrypted);
        } catch {
          return jsonResponse(
            {
              error:
                "The administrator MFA key cannot be decrypted. Restore the configured encryption key.",
            },
            503,
          );
        }
      }
      const challengeToken = createSessionToken();
      const challengeExpiresAt = new Date(
        Date.now() + ADMIN_MFA_CHALLENGE_TTL_SECONDS * 1000,
      );
      const mode = admin.mfaSecretEncrypted ? "VERIFY" : "ENROLL";
      await prisma.$transaction([
        prisma.adminMfaChallenge.deleteMany({
          where: { expiresAt: { lte: new Date() } },
        }),
        prisma.adminMfaChallenge.create({
          data: {
            tokenHash: hashSessionToken(challengeToken),
            adminId: admin.id,
            mode,
            expiresAt: challengeExpiresAt,
          },
        }),
        prisma.adminAuditEvent.create({
          data: {
            adminId: admin.id,
            actorName: admin.name,
            action: "ADMIN_LOGIN_MFA_PENDING",
            resourceType: "AdminUser",
            resourceId: admin.id,
            details: {
              actorRole: adminIsSuperAdmin ? "Super Admin" : "Admin",
              loginMethod: method,
              mfaMode: mode,
            },
            ...auditMetadata,
          },
        }),
      ]);
      const response = NextResponse.json(
        {
          success: true,
          requiresMfa: true,
          mfaMode: mode === "ENROLL" ? "enroll" : "verify",
        },
        { headers: { "Cache-Control": "no-store" } },
      );
      response.cookies.set(ADMIN_MFA_CHALLENGE_COOKIE, challengeToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        expires: challengeExpiresAt,
      });
      return response;
    }
  }

  if (agent?.mfaSecretEncrypted) {
    if (!getAgentMfaEncryptionKey()) {
      return jsonResponse(
        {
          error:
            "Agent two-factor authentication is active but encryption is not configured. Contact ILS support.",
        },
        503,
      );
    }
    try {
      decryptAgentMfaSecret(agent.mfaSecretEncrypted);
    } catch {
      return jsonResponse(
        {
          error:
            "The Agent authenticator key cannot be decrypted. Contact ILS support.",
        },
        503,
      );
    }

    const challengeToken = createSessionToken();
    const challengeExpiresAt = new Date(
      Date.now() + AGENT_MFA_CHALLENGE_TTL_SECONDS * 1000,
    );
    await prisma.$transaction([
      prisma.agentMfaChallenge.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      }),
      prisma.agentMfaChallenge.create({
        data: {
          tokenHash: hashSessionToken(challengeToken),
          agentId: agent.id,
          mode: "LOGIN_VERIFY",
          expiresAt: challengeExpiresAt,
        },
      }),
      prisma.adminAuditEvent.create({
        data: {
          actorName: agent.name,
          action: "AGENT_LOGIN_MFA_PENDING",
          resourceType: "Agent",
          resourceId: agent.id,
          details: { actorRole: "Agent", loginMethod: method },
          ...auditMetadata,
        },
      }),
    ]);
    const response = NextResponse.json(
      {
        success: true,
        requiresMfa: true,
        mfaType: "agent",
        mfaMode: "verify",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(AGENT_MFA_CHALLENGE_COOKIE, challengeToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: challengeExpiresAt,
    });
    return response;
  }

  const token = createSessionToken();
  const expiresAt = new Date(
    Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000,
  );
  let cookieName: string;
  let redirectTo: string;

  if (admin) {
    await prisma.$transaction(async (transaction) => {
      await transaction.adminSession.create({
        data: {
          adminId: admin.id,
          tokenHash: hashSessionToken(token),
          expiresAt,
        },
      });
      await transaction.adminAuditEvent.create({
        data: {
          adminId: admin.id,
          actorName: admin.name,
          action: "ADMIN_LOGIN",
          resourceType: "AdminUser",
          resourceId: admin.id,
          details: {
            actorRole: adminIsSuperAdmin ? "Super Admin" : "Admin",
            loginMethod: method,
          },
          ...auditMetadata,
        },
      });
    });
    cookieName = ADMIN_SESSION_COOKIE;
    redirectTo = "/admin";
  } else if (marketplaceUser) {
    await prisma.$transaction(async (transaction) => {
      await transaction.marketplaceUserSession.create({
        data: {
          userId: marketplaceUser.id,
          tokenHash: hashSessionToken(token),
          expiresAt,
        },
      });
      if (marketplaceUser.role === "SELLER" || marketplaceUser.role === "CUSTOMER") {
        await transaction.adminAuditEvent.create({
          data: {
            actorName: marketplaceUser.name,
            action:
              marketplaceUser.role === "SELLER" ? "SELLER_LOGIN" : "CUSTOMER_LOGIN",
            resourceType:
              marketplaceUser.role === "SELLER" ? "seller" : "customer",
            resourceId: marketplaceUser.id,
            ...(marketplaceUser.role === "CUSTOMER"
              ? { details: { actorRole: "Customer", loginMethod: method } }
              : { details: { actorRole: "Seller", loginMethod: method } }),
            ...auditMetadata,
          },
        });
      }
    });
    cookieName = MARKETPLACE_SESSION_COOKIE;
    redirectTo = marketplaceUser.role === "SELLER" ? "/seller" : "/account";
  } else if (agent) {
    await prisma.$transaction(async (transaction) => {
      await transaction.agentSession.create({
        data: {
          agentId: agent.id,
          tokenHash: hashSessionToken(token),
          expiresAt,
        },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: agent.name,
          action: "AGENT_LOGIN",
          resourceType: "agent",
          resourceId: agent.id,
          details: {
            actorRole: "Agent",
            workLocation: {
              country: agent.country,
              province: agent.province,
              district: agent.district,
              sector: agent.sector,
              cell: agent.cell,
              village: agent.village,
            },
          },
          ...auditMetadata,
        },
      });
    });
    cookieName = AGENT_SESSION_COOKIE;
    redirectTo = "/agent";
  } else {
    return jsonResponse({ error: "Email/phone or password is incorrect." }, 401);
  }

  const response = NextResponse.json(
    { success: true, redirectTo },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
  return response;
}
