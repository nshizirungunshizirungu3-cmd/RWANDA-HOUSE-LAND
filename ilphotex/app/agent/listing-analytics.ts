import type { DonutSlice } from "@/app/admin/admin-charts";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

const listingStatusColors: Record<string, string> = {
  PENDING: "#f59e0b",
  APPROVED: "#10b981",
  REJECTED: "#ef4444",
  SOLD: "#1768ac",
  RENTED: "#8b5cf6",
  EXPIRED: "#64748b",
  SUSPENDED: "#334155",
};

const categoryLabels: Record<string, string> = {
  HOUSE: "Houses",
  LAND: "Land",
  CAR: "Cars",
  OTHER: "Other",
};

const categoryColors = ["#1768ac", "#10b981", "#f59e0b", "#8b5cf6", "#64748b"];

export type AgentListingChartsData = {
  statusSlices: DonutSlice[];
  typeSlices: DonutSlice[];
  categorySlices: DonutSlice[];
  monthlyItems: { label: string; value: number; color: string }[];
};

export type AgentListingAnalytics = {
  listingCount: number;
  agentListingCount: number;
  sellerListingCount: number;
  statusCounts: { status: string; count: number }[];
  charts: AgentListingChartsData;
};

export async function getAgentListingAnalytics(
  agentId: string,
  assignedSellerIds: string[],
): Promise<AgentListingAnalytics> {
  const prisma = getPrisma();
  const listingScope: Prisma.ListingWhereInput = {
    OR: [
      { assignedAgentId: agentId },
      { sellerId: { in: assignedSellerIds } },
    ],
  };
  const [
    listingStatusGroups,
    listingTypeGroups,
    listingCategoryGroups,
    agentListingCount,
    sellerListingCount,
  ] = await Promise.all([
    prisma.listing.groupBy({
      by: ["status"],
      where: listingScope,
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["listingType"],
      where: listingScope,
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["category"],
      where: listingScope,
      _count: { _all: true },
    }),
    prisma.listing.count({
      where: { assignedAgentId: agentId, sellerId: null },
    }),
    prisma.listing.count({
      where: { sellerId: { in: assignedSellerIds } },
    }),
  ]);
  const countByType = new Map(
    listingTypeGroups.map((group) => [group.listingType, group._count._all]),
  );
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
  const monthlyItems = await Promise.all(
    monthRanges.map(async ({ start, end, label }) => ({
      label,
      value: await prisma.listing.count({
        where: {
          ...listingScope,
          createdAt: { gte: start, lt: end },
        },
      }),
      color: "#1768ac",
    })),
  );
  const listingCount = listingStatusGroups.reduce(
    (sum, group) => sum + group._count._all,
    0,
  );

  return {
    listingCount,
    agentListingCount,
    sellerListingCount,
    statusCounts: listingStatusGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    charts: {
      statusSlices: listingStatusGroups.map((group) => ({
        label: group.status.replaceAll("_", " "),
        count: group._count._all,
        color: listingStatusColors[group.status] ?? "#64748b",
      })),
      typeSlices: [
        {
          label: "For sale",
          count: countByType.get("SALE") ?? 0,
          color: "#1768ac",
        },
        {
          label: "For rent",
          count: countByType.get("RENT") ?? 0,
          color: "#10b981",
        },
        {
          label: "Not specified",
          count: countByType.get(null) ?? 0,
          color: "#94a3b8",
        },
      ],
      categorySlices: [...listingCategoryGroups]
        .sort((left, right) =>
          (left.category ?? "").localeCompare(right.category ?? ""),
        )
        .map((group, index) => ({
          label: group.category
            ? categoryLabels[group.category] ?? group.category
            : "Uncategorized",
          count: group._count._all,
          color: categoryColors[index % categoryColors.length],
        })),
      monthlyItems,
    },
  };
}
