import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  hashSessionToken,
} from "@/lib/admin-auth";
import {
  AGENT_SESSION_COOKIE,
  MARKETPLACE_SESSION_COOKIE,
} from "@/lib/account-auth";
import { getPrisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const adminToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const marketplaceToken = request.cookies.get(MARKETPLACE_SESSION_COOKIE)?.value;
  const agentToken = request.cookies.get(AGENT_SESSION_COOKIE)?.value;
  const prisma = getPrisma();

  await Promise.all([
    adminToken && /^[\da-f]{64}$/i.test(adminToken)
      ? prisma.adminSession.deleteMany({
          where: { tokenHash: hashSessionToken(adminToken) },
        })
      : Promise.resolve(),
    marketplaceToken && /^[\da-f]{64}$/i.test(marketplaceToken)
      ? prisma.marketplaceUserSession.deleteMany({
          where: { tokenHash: hashSessionToken(marketplaceToken) },
        })
      : Promise.resolve(),
    agentToken && /^[\da-f]{64}$/i.test(agentToken)
      ? prisma.agentSession.deleteMany({
          where: { tokenHash: hashSessionToken(agentToken) },
        })
      : Promise.resolve(),
  ]);

  const response = new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
  for (const cookieName of [
    ADMIN_SESSION_COOKIE,
    MARKETPLACE_SESSION_COOKIE,
    AGENT_SESSION_COOKIE,
  ]) {
    response.cookies.set(cookieName, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
