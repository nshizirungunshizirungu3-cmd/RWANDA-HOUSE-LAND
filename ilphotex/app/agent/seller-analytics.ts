import type { DonutSlice } from "@/app/admin/admin-charts";
import type { Prisma } from "@/generated/prisma/client";
import { findMongoSupportThreads } from "@/lib/mongo-support";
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

export type AgentSellerAnalytics = {
  activeSellerCount: number;
  sellerListingCount: number;
  sellerWithLocationCount: number;
  assignmentCounts: { status: string; count: number }[];
  listingStatusCounts: { status: string; count: number }[];
  requestStatusCounts: { status: string; count: number }[];
  openRequestCount: number;
  conversationCount: number;
  followUps: {
    pending: number;
    overdue: number;
    completed: number;
  };
  charts: {
    listingStatusSlices: DonutSlice[];
    listingTypeSlices: DonutSlice[];
    listingCategorySlices: DonutSlice[];
    requestStatusSlices: DonutSlice[];
    assignmentSlices: DonutSlice[];
    followUpSlices: DonutSlice[];
    monthlyListingItems: { label: string; value: number; color: string }[];
    sellerProvinceItems: { label: string; value: number; color: string }[];
  };
};

export async function getAgentSellerAnalytics(
  agentId: string,
  sellerIds: string[],
): Promise<AgentSellerAnalytics> {
  const prisma = getPrisma();
  const listingWhere: Prisma.ListingWhereInput = {
    sellerId: { in: sellerIds },
  };
  const followUpWhere: Prisma.AgentFollowUpWhereInput = {
    agentId,
    sellerAssignmentId: { not: null },
    sellerAssignment: { is: { agentId } },
  };
  const now = new Date();
  const [
    listingStatusGroups,
    listingTypeGroups,
    listingCategoryGroups,
    supportThreads,
    pendingFollowUpCount,
    overdueFollowUpCount,
    completedFollowUpCount,
    provinceGroups,
    assignmentGroups,
    sellerWithLocationCount,
  ] = await Promise.all([
    prisma.listing.groupBy({
      by: ["status"],
      where: listingWhere,
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["listingType"],
      where: listingWhere,
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["category"],
      where: listingWhere,
      _count: { _all: true },
    }),
    findMongoSupportThreads(
      { sellerId: { $in: sellerIds }, channel: "SELLER" },
      { limit: 10_000 },
    ),
    prisma.agentFollowUp.count({
      where: { ...followUpWhere, completedAt: null },
    }),
    prisma.agentFollowUp.count({
      where: {
        ...followUpWhere,
        completedAt: null,
        dueAt: { lt: now },
      },
    }),
    prisma.agentFollowUp.count({
      where: { ...followUpWhere, completedAt: { not: null } },
    }),
    prisma.marketplaceUser.groupBy({
      by: ["province"],
      where: { id: { in: sellerIds }, role: "SELLER" },
      _count: { _all: true },
      orderBy: { _count: { province: "desc" } },
      take: 6,
    }),
    prisma.sellerAgentAssignment.groupBy({
      by: ["status"],
      where: { agentId },
      _count: { _all: true },
    }),
    prisma.marketplaceUser.count({
      where: {
        id: { in: sellerIds },
        role: "SELLER",
        province: { not: null },
      },
    }),
  ]);
  const countByType = new Map(
    listingTypeGroups.map((group) => [group.listingType, group._count._all]),
  );
  const requestStatusGroups = [...new Set(supportThreads.map((thread) => thread.status))]
    .map((status) => ({
      status,
      _count: { _all: supportThreads.filter((thread) => thread.status === status).length },
    }));
  const requestCounts = new Map(
    requestStatusGroups.map((group) => [group.status, group._count._all]),
  );
  const assignmentCounts = assignmentGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
  }));
  const listingStatusCounts = listingStatusGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
  }));
  const requestStatusCounts = requestStatusGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
  }));
  const sellerListingCount = listingStatusGroups.reduce(
    (sum, group) => sum + group._count._all,
    0,
  );
  const openRequestCount =
    (requestCounts.get("OPEN") ?? 0) +
    (requestCounts.get("IN_PROGRESS") ?? 0);
  const conversationCount = requestStatusGroups.reduce(
    (sum, group) => sum + group._count._all,
    0,
  );
  const upcomingFollowUpCount = Math.max(
    pendingFollowUpCount - overdueFollowUpCount,
    0,
  );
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
  const monthlyListingItems = await Promise.all(
    monthRanges.map(async ({ start, end, label }) => ({
      label,
      value: await prisma.listing.count({
        where: {
          ...listingWhere,
          createdAt: { gte: start, lt: end },
        },
      }),
      color: "#1768ac",
    })),
  );

  return {
    activeSellerCount: new Set(sellerIds).size,
    sellerListingCount,
    sellerWithLocationCount,
    assignmentCounts,
    listingStatusCounts,
    requestStatusCounts,
    openRequestCount,
    conversationCount,
    followUps: {
      pending: pendingFollowUpCount,
      overdue: overdueFollowUpCount,
      completed: completedFollowUpCount,
    },
    charts: {
      listingStatusSlices: listingStatusGroups.map((group) => ({
        label: group.status.replaceAll("_", " "),
        count: group._count._all,
        color: listingStatusColors[group.status] ?? "#64748b",
      })),
      listingTypeSlices: [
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
      listingCategorySlices: [...listingCategoryGroups]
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
      requestStatusSlices: (["OPEN", "IN_PROGRESS", "RESOLVED"] as const).map(
        (status, index) => ({
          label: status.replaceAll("_", " "),
          count: requestCounts.get(status) ?? 0,
          color: ["#f59e0b", "#1768ac", "#10b981"][index],
        }),
      ),
      assignmentSlices: [
        {
          label: "Active",
          count:
            assignmentCounts.find(({ status }) => status === "ACTIVE")?.count ??
            0,
          color: "#10b981",
        },
        {
          label: "Ended",
          count:
            assignmentCounts.find(({ status }) => status === "ENDED")?.count ??
            0,
          color: "#64748b",
        },
      ],
      followUpSlices: [
        {
          label: "Upcoming",
          count: upcomingFollowUpCount,
          color: "#1768ac",
        },
        {
          label: "Overdue",
          count: overdueFollowUpCount,
          color: "#f59e0b",
        },
        {
          label: "Completed",
          count: completedFollowUpCount,
          color: "#10b981",
        },
      ],
      monthlyListingItems,
      sellerProvinceItems: provinceGroups.map((group) => ({
        label: group.province || "Not set",
        value: group._count._all,
        color: "#80c813",
      })),
    },
  };
}
