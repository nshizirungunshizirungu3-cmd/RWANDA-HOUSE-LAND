import { cookies } from "next/headers";
import { hashSessionToken } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";

export const MARKETPLACE_SESSION_COOKIE = "ils_marketplace_session";
export const AGENT_SESSION_COOKIE = "ils_agent_session";

type MarketplaceAccount = {
  type: "customer" | "seller";
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  sellerStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | null;
};

type AgentAccount = {
  type: "agent";
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: "PENDING" | "SHORTLISTED" | "APPROVED" | "REJECTED" | "SUSPENDED";
};

export type PublicAccount = MarketplaceAccount | AgentAccount;

async function getMarketplaceAccount(): Promise<MarketplaceAccount | null> {
  const token = (await cookies()).get(MARKETPLACE_SESSION_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) {
    return null;
  }

  const prisma = getPrisma();
  const tokenHash = hashSessionToken(token);
  const session = await prisma.marketplaceUserSession.findUnique({
    where: { tokenHash },
    select: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          sellerStatus: true,
          isActive: true,
        },
      },
      expiresAt: true,
    },
  });

  if (!session) {
    return null;
  }
  if (session.expiresAt <= new Date()) {
    await prisma.marketplaceUserSession.deleteMany({ where: { tokenHash } });
    return null;
  }
  if (!session.user.isActive) {
    await prisma.marketplaceUserSession.deleteMany({ where: { tokenHash } });
    return null;
  }

  return {
    type: session.user.role === "SELLER" ? "seller" : "customer",
    ...session.user,
  };
}

async function getAgentAccount(): Promise<AgentAccount | null> {
  const token = (await cookies()).get(AGENT_SESSION_COOKIE)?.value;
  if (!token || !/^[\da-f]{64}$/i.test(token)) {
    return null;
  }

  const prisma = getPrisma();
  const tokenHash = hashSessionToken(token);
  const session = await prisma.agentSession.findUnique({
    where: { tokenHash },
    select: {
      agent: {
        select: { id: true, name: true, email: true, phone: true, status: true },
      },
      expiresAt: true,
    },
  });

  if (!session) {
    return null;
  }
  if (session.expiresAt <= new Date()) {
    await prisma.agentSession.deleteMany({ where: { tokenHash } });
    return null;
  }
  if (session.agent.status === "SUSPENDED") {
    await prisma.agentSession.deleteMany({ where: { tokenHash } });
    return null;
  }

  return {
    type: "agent",
    id: session.agent.id,
    name: session.agent.name,
    email: session.agent.email,
    phone: session.agent.phone,
    status: session.agent.status,
  };
}

export async function getPublicAccountSession(): Promise<PublicAccount | null> {
  const marketplaceAccount = await getMarketplaceAccount();
  if (marketplaceAccount) {
    return marketplaceAccount;
  }
  return getAgentAccount();
}
