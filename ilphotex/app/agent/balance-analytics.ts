import type { DonutSlice } from "@/app/admin/admin-charts";
import { getPrisma } from "@/lib/prisma";

export type AgentBalanceAnalytics = {
  commissionStatusCounts: {
    status: string;
    count: number;
    amount: number;
  }[];
  paymentStatusCounts: {
    status: string;
    count: number;
    amount: number;
  }[];
  commissionCount: number;
  paymentCount: number;
  charts: {
    commissionStatusSlices: DonutSlice[];
    paymentStatusSlices: DonutSlice[];
    monthlyCommissionItems: { label: string; value: number; color: string }[];
  };
};

export async function getAgentBalanceAnalytics(
  agentId: string,
): Promise<AgentBalanceAnalytics> {
  const prisma = getPrisma();
  const [
    commissionGroups,
    paymentGroups,
  ] = await Promise.all([
    prisma.agentCommission.groupBy({
      by: ["status"],
      where: { agentId },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({
      by: ["status"],
      where: { transaction: { is: { agentId } } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);
  const commissionStatusCounts = commissionGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
    amount: Number(group._sum.amount ?? 0),
  }));
  const paymentStatusCounts = paymentGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
    amount: Number(group._sum.amount ?? 0),
  }));
  const commissionColors: Record<string, string> = {
    PENDING: "#f59e0b",
    APPROVED: "#1768ac",
    PAID: "#10b981",
    VOID: "#64748b",
  };
  const paymentColors: Record<string, string> = {
    PENDING: "#f59e0b",
    COMPLETED: "#10b981",
    FAILED: "#ef4444",
    REFUNDED: "#64748b",
  };
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    year: "2-digit",
    timeZone: "Africa/Kigali",
  });
  const now = new Date();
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
  const monthlyCommissionItems = await Promise.all(
    monthRanges.map(async ({ start, end, label }) => {
      const result = await prisma.agentCommission.aggregate({
        where: {
          agentId,
          status: { not: "VOID" },
          createdAt: { gte: start, lt: end },
        },
        _sum: { amount: true },
      });
      return {
        label,
        value: Number(result._sum.amount ?? 0),
        color: "#10b981",
      };
    }),
  );

  return {
    commissionStatusCounts,
    paymentStatusCounts,
    commissionCount: commissionStatusCounts.reduce(
      (sum, item) => sum + item.count,
      0,
    ),
    paymentCount: paymentStatusCounts.reduce(
      (sum, item) => sum + item.count,
      0,
    ),
    charts: {
      commissionStatusSlices: commissionStatusCounts.map((item) => ({
        label: item.status.replaceAll("_", " "),
        count: item.count,
        color: commissionColors[item.status] ?? "#64748b",
      })),
      paymentStatusSlices: paymentStatusCounts.map((item) => ({
        label: item.status.replaceAll("_", " "),
        count: item.count,
        color: paymentColors[item.status] ?? "#64748b",
      })),
      monthlyCommissionItems,
    },
  };
}
