import type { DonutSlice } from "@/app/admin/admin-charts";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

const categoryLabels: Record<string, string> = {
  HOUSE: "Houses",
  LAND: "Land",
  CAR: "Cars",
  OTHER: "Other",
};

const categoryColors = ["#1768ac", "#10b981", "#f59e0b", "#8b5cf6", "#64748b"];

export type AgentCustomerAnalytics = {
  inquiryCount: number;
  statusCounts: { status: string; count: number }[];
  linkedInquiryCount: number;
  followUps: {
    pending: number;
    overdue: number;
    completed: number;
  };
  charts: {
    inquiryStatusSlices: DonutSlice[];
    followUpSlices: DonutSlice[];
    listingTypeSlices: DonutSlice[];
    listingCategorySlices: DonutSlice[];
    monthlyInquiryItems: { label: string; value: number; color: string }[];
  };
};

export async function getAgentCustomerAnalytics(
  agentId: string,
): Promise<AgentCustomerAnalytics> {
  const prisma = getPrisma();
  const inquiryWhere: Prisma.CustomerInquiryWhereInput = {
    assignedAgentId: agentId,
  };
  const followUpWhere: Prisma.AgentFollowUpWhereInput = {
    agentId,
    customerInquiryId: { not: null },
  };
  const interestedListingsWhere: Prisma.ListingWhereInput = {
    customerInquiries: { some: { assignedAgentId: agentId } },
  };
  const now = new Date();
  const [
    inquiryStatusGroups,
    linkedInquiryCount,
    pendingFollowUpCount,
    overdueFollowUpCount,
    completedFollowUpCount,
    listingTypeGroups,
    listingCategoryGroups,
  ] = await Promise.all([
    prisma.customerInquiry.groupBy({
      by: ["status"],
      where: inquiryWhere,
      _count: { _all: true },
    }),
    prisma.customerInquiry.count({
      where: { ...inquiryWhere, listingId: { not: null } },
    }),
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
    prisma.listing.groupBy({
      by: ["listingType"],
      where: interestedListingsWhere,
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["category"],
      where: interestedListingsWhere,
      _count: { _all: true },
    }),
  ]);
  const statusCounts = inquiryStatusGroups.map((group) => ({
    status: group.status,
    count: group._count._all,
  }));
  const countByStatus = new Map(
    statusCounts.map((item) => [item.status, item.count]),
  );
  const listingTypeCounts = new Map(
    listingTypeGroups.map((group) => [group.listingType, group._count._all]),
  );
  const inquiryCount = statusCounts.reduce(
    (sum, item) => sum + item.count,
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
  const monthlyInquiryItems = await Promise.all(
    monthRanges.map(async ({ start, end, label }) => ({
      label,
      value: await prisma.customerInquiry.count({
        where: {
          ...inquiryWhere,
          createdAt: { gte: start, lt: end },
        },
      }),
      color: "#1768ac",
    })),
  );

  return {
    inquiryCount,
    statusCounts,
    linkedInquiryCount,
    followUps: {
      pending: pendingFollowUpCount,
      overdue: overdueFollowUpCount,
      completed: completedFollowUpCount,
    },
    charts: {
      inquiryStatusSlices: (["OPEN", "ASSIGNED", "CLOSED"] as const).map(
        (status, index) => ({
          label: status.replaceAll("_", " "),
          count: countByStatus.get(status) ?? 0,
          color: ["#f59e0b", "#1768ac", "#10b981"][index],
        }),
      ),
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
      listingTypeSlices: [
        {
          label: "For sale",
          count: listingTypeCounts.get("SALE") ?? 0,
          color: "#1768ac",
        },
        {
          label: "For rent",
          count: listingTypeCounts.get("RENT") ?? 0,
          color: "#10b981",
        },
        {
          label: "Not specified",
          count: listingTypeCounts.get(null) ?? 0,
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
      monthlyInquiryItems,
    },
  };
}
