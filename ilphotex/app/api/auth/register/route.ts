import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  hashSessionToken,
} from "@/lib/admin-auth";
import {
  AGENT_SESSION_COOKIE,
  MARKETPLACE_SESSION_COOKIE,
} from "@/lib/account-auth";
import { consumeHumanCheckChallenge } from "@/lib/human-check";
import { hashPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonResponse(
  body: {
    error?: string;
    code?: string;
    success?: boolean;
    redirectTo?: string;
  },
  status = 200,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Enter your account details." }, 400);
  }

  if (!isRecord(body)) {
    return jsonResponse({ error: "Enter your account details." }, 400);
  }

  const { name, method, identifier, password, accountType, challengeId, answer } = body;
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 80 ||
    (method !== "email" && method !== "phone") ||
    typeof identifier !== "string" ||
    identifier.length > 254 ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 1024 ||
    (accountType !== "customer" &&
      accountType !== "seller" &&
      accountType !== "agent") ||
    typeof challengeId !== "string" ||
    typeof answer !== "string"
  ) {
    return jsonResponse({ error: "Check the account details and try again." }, 400);
  }
  const agentEmail =
    typeof body.agentEmail === "string"
      ? body.agentEmail.trim().toLowerCase()
      : "";
  const agentPhoneInput =
    typeof body.agentPhone === "string" ? body.agentPhone.trim() : "";
  const agentPhone =
    agentPhoneInput.length <= 30 ? normalizePhone(agentPhoneInput) : null;
  if (
    accountType === "agent" &&
    (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(agentEmail) ||
      agentEmail.length > 254 ||
      !agentPhone)
  ) {
    return jsonResponse(
      { error: "Enter a valid email address and phone number for the agent." },
      400,
    );
  }
  const agentLocationFields = [
    "country",
    "province",
    "district",
    "sector",
    "cell",
    "village",
  ] as const;
  if (
    accountType === "agent" &&
    agentLocationFields.some((field) => {
      const value = body[field];
      return (
        typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > 100
      );
    })
  ) {
    return jsonResponse(
      { error: "Enter every agent work-location field (up to 100 characters each)." },
      400,
    );
  }
  const referralSource =
    typeof body.referralSource === "string" ? body.referralSource.trim() : "";
  if (
    accountType === "agent" &&
    (!referralSource || referralSource.length > 200)
  ) {
    return jsonResponse(
      { error: "Tell us where you heard about ILS (up to 200 characters)." },
      400,
    );
  }
  const locationValue = (field: (typeof agentLocationFields)[number]) => {
    const value = body[field];
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };
  const registeredWorkLocation = {
    country: locationValue("country"),
    province: locationValue("province"),
    district: locationValue("district"),
    sector: locationValue("sector"),
    cell: locationValue("cell"),
    village: locationValue("village"),
  };
  if (
    accountType === "customer" &&
    agentLocationFields.some((field) => {
      const value = body[field];
      return (
        value !== undefined &&
        (typeof value !== "string" || value.trim().length > 100)
      );
    })
  ) {
    return jsonResponse(
      { error: "Customer location fields must be 100 characters or fewer." },
      400,
    );
  }

  const normalizedIdentifier =
    method === "email"
      ? identifier.trim().toLowerCase()
      : normalizePhone(identifier);

  if (
    !normalizedIdentifier ||
    (method === "email" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedIdentifier)) ||
    (accountType === "agent" && normalizedIdentifier !== agentEmail)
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
  const where =
    accountType === "agent"
      ? {
          OR: [
            { email: agentEmail },
            { phone: agentPhone ?? "" },
          ],
        }
      : method === "email"
        ? { email: normalizedIdentifier }
        : { phone: normalizedIdentifier };
  const [admin, marketplaceUser, agent] = await Promise.all([
    prisma.adminUser.findFirst({ where, select: { id: true } }),
    prisma.marketplaceUser.findFirst({ where, select: { id: true } }),
    prisma.agent.findFirst({ where, select: { id: true } }),
  ]);
  if (admin || marketplaceUser || agent) {
    return jsonResponse(
      { error: "An account with this email or phone already exists." },
      409,
    );
  }

  const passwordHash = await hashPassword(password);
  if (accountType === "agent") {
    const agent = await prisma.$transaction(async (transaction) => {
      const createdAgent = await transaction.agent.create({
        data: {
          name: name.trim(),
          email: agentEmail,
          phone: agentPhone,
          passwordHash,
          status: "PENDING",
          ...registeredWorkLocation,
          referralSource,
        },
        select: { id: true },
      });
      await transaction.kycRecord.create({
        data: { agentId: createdAgent.id, legalName: name.trim() },
      });
      await transaction.adminAuditEvent.create({
        data: {
          actorName: name.trim(),
          action: "AGENT_REGISTERED",
          resourceType: "agent",
          resourceId: createdAgent.id,
          details: { workLocation: registeredWorkLocation },
          ipAddress:
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
            null,
          userAgent: request.headers.get("user-agent"),
        },
      });
      return createdAgent;
    });

    const token = createSessionToken();
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000);
    await prisma.agentSession.create({
      data: {
        agentId: agent.id,
        tokenHash: hashSessionToken(token),
        expiresAt,
      },
    });

    const response = jsonResponse({ success: true, redirectTo: "/account" });
    response.cookies.set(AGENT_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      expires: expiresAt,
    });
    return response;
  }

  const user = await prisma.$transaction(async (transaction) => {
    const createdUser = await transaction.marketplaceUser.create({
      data: {
        name: name.trim(),
        email: method === "email" ? normalizedIdentifier : null,
        phone: method === "phone" ? normalizedIdentifier : null,
        passwordHash,
        role: accountType === "seller" ? "SELLER" : "CUSTOMER",
        sellerStatus: accountType === "seller" ? "PENDING" : null,
        ...(accountType === "customer" ? registeredWorkLocation : {}),
      },
      select: { id: true },
    });
    await transaction.kycRecord.create({
      data: {
        marketplaceUserId: createdUser.id,
        legalName: name.trim(),
      },
    });
    await transaction.adminAuditEvent.create({
      data: {
        actorName: name.trim(),
        action: accountType === "seller" ? "SELLER_REGISTERED" : "CUSTOMER_REGISTERED",
        resourceType: accountType === "seller" ? "seller" : "customer",
        resourceId: createdUser.id,
        ...(accountType === "customer"
          ? { details: { location: registeredWorkLocation } }
          : {}),
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          null,
        userAgent: request.headers.get("user-agent"),
      },
    });
    return createdUser;
  });

  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000);
  await prisma.marketplaceUserSession.create({
    data: {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt,
    },
  });

  const response = jsonResponse({ success: true, redirectTo: "/account" });
  response.cookies.set(MARKETPLACE_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
  return response;
}
