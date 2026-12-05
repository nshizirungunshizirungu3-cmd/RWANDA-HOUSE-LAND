import type { DonutSlice } from "@/app/admin/admin-charts";
import {
  countMongoSupportMessagesByAuthorType,
  findMongoSupportThreads,
} from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";

const statusColors: Record<string, string> = {
  OPEN: "#f59e0b",
  IN_PROGRESS: "#1768ac",
  RESOLVED: "#10b981",
};

const authorColors: Record<string, string> = {
  AGENT: "#1768ac",
  ADMIN: "#8b5cf6",
  SELLER: "#10b981",
  CUSTOMER: "#f59e0b",
  GUEST: "#64748b",
};

export type AgentMessageAnalytics = {
  statusCounts: { status: string; count: number }[];
  totalThreadCount: number;
  charts: {
    statusSlices: DonutSlice[];
    authorSlices: DonutSlice[];
    monthlyThreadItems: { label: string; value: number; color: string }[];
  };
};

export async function getAgentMessageAnalytics(
  agentId: string,
  channel: "CUSTOMER" | "SELLER" | "AGENT",
): Promise<AgentMessageAnalytics> {
  let threads = await findMongoSupportThreads(
    channel === "CUSTOMER" ? { channel } : { channel, agentId },
    { limit: 10_000 },
  );
  if (channel === "CUSTOMER") {
    const assignedListings = await getPrisma().listing.findMany({
      where: { assignedAgentId: agentId },
      select: { id: true },
    });
    const listingIds = new Set(assignedListings.map((listing) => listing.id));
    threads = threads.filter(
      (thread) => thread.agentId === agentId || (thread.listingId && listingIds.has(thread.listingId)),
    );
  }
  const authorCounts = await countMongoSupportMessagesByAuthorType(
    threads.map((thread) => thread.id),
  );
  const statusCounts = ["OPEN", "IN_PROGRESS", "RESOLVED"].map((status) => ({
    status,
    count: threads.filter((thread) => thread.status === status).length,
  }));
  const now = new Date();
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    year: "2-digit",
    timeZone: "Africa/Kigali",
  });
  const monthRanges = Array.from({ length: 6 }, (_, index) => {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
    );
    return {
      start,
      end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)),
      label: monthFormatter.format(start),
    };
  });
  const monthlyThreadItems = monthRanges.map(({ start, end, label }) => ({
    label,
    value: threads.filter(
      (thread) => thread.createdAt >= start && thread.createdAt < end,
    ).length,
    color: "#1768ac",
  }));
  const totalThreadCount = statusCounts.reduce((sum, item) => sum + item.count, 0);

  return {
    statusCounts,
    totalThreadCount,
    charts: {
      statusSlices: statusCounts.map((item) => ({
        label: item.status.replaceAll("_", " "),
        count: item.count,
        color: statusColors[item.status],
      })),
      authorSlices: [...authorCounts].map(([authorType, count]) => ({
        label: authorType.replaceAll("_", " "),
        count,
        color: authorColors[authorType] ?? "#64748b",
      })),
      monthlyThreadItems,
    },
  };
}
