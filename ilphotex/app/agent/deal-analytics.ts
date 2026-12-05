import type { DonutSlice } from "@/app/admin/admin-charts";
import { getPrisma } from "@/lib/prisma";

const transactionStatusColors: Record<string, string> = {
  PENDING: "#f59e0b",
  COMPLETED: "#10b981",
  CANCELLED: "#ef4444",
  FAILED: "#64748b",
};

export type AgentDealAnalytics = {
  breakdown: {
    status: string;
    type: string;
    count: number;
    amount: number;
  }[];
  statusCounts: { status: string; count: number; amount: number }[];
  typeCounts: { type: string; count: number; amount: number }[];
  commissionStatusCounts: {
    status: string;
    count: number;
    amount: number;
  }[];
  commissionStatusSlices: DonutSlice[];
  monthlyDealItems: { label: string; value: number; color: string }[];
  totalCount: number;
};

export async function getAgentDealAnalytics(
  agentId: string,
): Promise<AgentDealAnalytics> {
  const prisma = getPrisma();
  const now = new Date();
  const [
    transactionGroups,
    commissionStatusGroups,
  ] = await Promise.all([
    prisma.propertyTransaction.groupBy({
      by: ["status", "transactionType"],
      where: { agentId },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.agentCommission.groupBy({
      by: ["status"],
      where: { agentId },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);
  const breakdown = transactionGroups.map((group) => ({
    status: group.status,
    type: group.transactionType,
    count: group._count._all,
    amount: Number(group._sum.amount ?? 0),
  }));
  const statuses = ["PENDING", "COMPLETED", "CANCELLED", "FAILED"] as const;
  const types = ["SALE", "RENT"] as const;
  const statusCounts = statuses.map((status) => {
    const matches = breakdown.filter((group) => group.status === status);
    return {
      status,
      count: matches.reduce((sum, group) => sum + group.count, 0),
      amount: matches.reduce((sum, group) => sum + group.amount, 0),
    };
  });
  const typeCounts = types.map((type) => {
    const matches = breakdown.filter((group) => group.type === type);
    return {
      type,
      count: matches.reduce((sum, group) => sum + group.count, 0),
      amount: matches.reduce((sum, group) => sum + group.amount, 0),
    };
  });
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
      end: new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
      ),
      label: monthFormatter.format(start),
    };
  });
  const monthlyDealItems = await Promise.all(
    monthRanges.map(async ({ start, end, label }) => ({
      label,
      value: await prisma.propertyTransaction.count({
        where: {
          agentId,
          createdAt: { gte: start, lt: end },
        },
      }),
      color: "#1768ac",
    })),
  );
  const totalCount = statusCounts.reduce((sum, item) => sum + item.count, 0);
  const commissionStatusCounts = commissionStatusGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
    amount: Number(group._sum.amount ?? 0),
  }));

  return {
    breakdown,
    statusCounts,
    typeCounts,
    commissionStatusCounts,
    totalCount,
    commissionStatusSlices: commissionStatusCounts.map((group) => ({
      label: group.status.replaceAll("_", " "),
      count: group.count,
      color:
        group.status === "PAID"
          ? "#10b981"
          : group.status === "APPROVED"
            ? "#1768ac"
            : group.status === "PENDING"
              ? "#f59e0b"
              : "#64748b",
    })),
    monthlyDealItems,
  };
}

export function getAgentDealChartSlices(
  analytics: AgentDealAnalytics,
): {
  statusSlices: DonutSlice[];
  typeSlices: DonutSlice[];
} {
  return {
    statusSlices: analytics.statusCounts
      .filter((item) => item.count > 0)
      .map((item) => ({
        label: item.status.replaceAll("_", " "),
        count: item.count,
        color: transactionStatusColors[item.status] ?? "#64748b",
      })),
    typeSlices: analytics.typeCounts.map((item, index) => ({
      label: item.type === "SALE" ? "Sales" : "Rentals",
      count: item.count,
      color: index === 0 ? "#1768ac" : "#8b5cf6",
    })),
  };
}
