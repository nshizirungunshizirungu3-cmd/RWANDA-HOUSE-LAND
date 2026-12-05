import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import {
  countMongoSupportThreads,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
} from "@/lib/mongo-support";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
  type DonutSlice,
} from "../admin-charts";
import AdminShell from "../admin-shell";
import AdminStatCard from "../admin-stat-card";
import ViewRecordLink from "../view-record-link";
import SellerAssignmentForm from "../sellers/seller-assignment-form";
import AgentCommissionActions from "./agent-commission-actions";
import AgentStatusActions from "./agent-status-actions";

const agentStatuses = [
  "PENDING",
  "SHORTLISTED",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
] as const;
type AgentStatus = (typeof agentStatuses)[number];
type SearchParams = Promise<{
  page?: string;
  q?: string;
  section?: string;
  status?: string;
}>;

const agentSections = [
  "overview",
  "registration",
  "assignment",
  "listings",
  "customers",
  "performance",
  "location",
  "all-info",
  "messages",
  "support",
  "audit",
  "commission",
] as const;
type AgentSection = (typeof agentSections)[number] | "all";
const agentSectionLabels: Record<AgentSection, string> = {
  all: "All Agents",
  overview: "Agent Overview",
  registration: "Agent Registration",
  assignment: "Agent–Seller Assignment",
  listings: "Agent Listings",
  customers: "Agent Customers",
  performance: "Agent Performance",
  location: "Agent Location",
  "all-info": "Agent All Info",
  messages: "Agent Messages",
  support: "Agent Support",
  audit: "Agent Audit",
  commission: "Agent Commission",
};

const pageSize = 15;
const statusLabels: Record<AgentStatus, string> = {
  PENDING: "Waiting for review",
  SHORTLISTED: "Shortlisted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};
const statusColors: Record<AgentStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  SHORTLISTED: "bg-sky-50 text-sky-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-violet-50 text-violet-700",
};
const agentChartColors: Record<AgentStatus, string> = {
  PENDING: "#f2cb19",
  SHORTLISTED: "#0ea5e9",
  APPROVED: "#80c813",
  REJECTED: "#ef4444",
  SUSPENDED: "#8b5cf6",
};

function isAgentStatus(value: string): value is AgentStatus {
  return agentStatuses.some((status) => status === value);
}

function isAgentSection(value: string): value is AgentSection {
  return value === "all" || agentSections.some((section) => section === value);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function formatMoney(value: { toString(): string } | number) {
  const amount = typeof value === "number" ? value : Number(value.toString());
  return `RWF ${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function PageNavigation({
  page,
  pageCount,
  href,
}: {
  page: number;
  pageCount: number;
  href: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-sm sm:px-6">
      <p className="text-slate-500">Page {page} of {pageCount}</p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50" href={href(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link className="rounded-lg bg-[#073b70] px-3 py-2 font-semibold text-white hover:bg-[#0b4d8c]" href={href(page + 1)}>
            Next
          </Link>
        ) : null}
      </div>
    </div>
  );
}

async function AgentManagement({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!(await hasAdminPermission(admin.id, "agents.manage"))) {
    redirect("/admin");
  }
  const [
    canViewKyc,
    canViewMessages,
    canViewAudit,
    canViewPayments,
    canViewCustomers,
    canViewListings,
    canManageSellers,
  ] =
    await Promise.all([
      hasAdminPermission(admin.id, "kyc.review"),
      hasAdminPermission(admin.id, "messages.manage"),
      hasAdminPermission(admin.id, "audit.view"),
      hasAdminPermission(admin.id, "payments.manage"),
      hasAdminPermission(admin.id, "customers.manage"),
      hasAdminPermission(admin.id, "listings.manage"),
      hasAdminPermission(admin.id, "sellers.manage"),
    ]);

  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100) ?? "";
  const section =
    params.section && isAgentSection(params.section)
      ? params.section
      : "all";
  const statusFilterAll = params.status === "ALL";
  const statusFilterReview =
    params.status === "REVIEW" ||
    (!params.status && section === "registration");
  const selectedStatus =
    statusFilterAll || statusFilterReview
      ? undefined
      : params.status && isAgentStatus(params.status)
        ? params.status
        : section === "registration"
          ? "PENDING"
          : section === "all"
            ? "APPROVED"
            : undefined;
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const where = {
    ...(statusFilterReview
      ? { status: { in: ["PENDING", "SHORTLISTED"] as AgentStatus[] } }
      : selectedStatus
        ? { status: selectedStatus }
        : {}),
    ...(section === "assignment"
      ? { assignments: { some: { status: "ACTIVE" as const } } }
      : {}),
    ...(section === "listings" ? { listings: { some: {} } } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query, mode: "insensitive" as const } },
            { country: { contains: query, mode: "insensitive" as const } },
            { province: { contains: query, mode: "insensitive" as const } },
            { district: { contains: query, mode: "insensitive" as const } },
            { sector: { contains: query, mode: "insensitive" as const } },
            { cell: { contains: query, mode: "insensitive" as const } },
            { village: { contains: query, mode: "insensitive" as const } },
            { referralSource: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const approvedSellerWhere = {
    role: "SELLER" as const,
    sellerStatus: "APPROVED" as const,
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const prisma = getPrisma();
  const chartNow = new Date();
  const chartStartDate = new Date(
    Date.UTC(chartNow.getUTCFullYear(), chartNow.getUTCMonth() - 5, 1),
  );
  const chartEndDate = new Date(
    Date.UTC(chartNow.getUTCFullYear(), chartNow.getUTCMonth() + 1, 1),
  );
  const [
    agentCount,
    totalCount,
    pendingCount,
    shortlistedCount,
    approvedCount,
    activeCount,
    inactiveCount,
    enabledAccountCount,
    disabledAccountCount,
    agentStatusCounts,
    activeAssignmentCount,
    managedListingCount,
    inquiryCount,
    transactionGroups,
    provinceGroups,
    topAssignmentGroups,
    topListingGroups,
    topInquiryGroups,
    monthlyAgentRegistrations,
    recentCompletedTransactions,
    commissionStatusGroups,
    agents,
  ] = await Promise.all([
    prisma.agent.count(),
    prisma.agent.count({ where }),
    prisma.agent.count({ where: { status: "PENDING" } }),
    prisma.agent.count({ where: { status: "SHORTLISTED" } }),
    prisma.agent.count({ where: { status: "APPROVED" } }),
    prisma.agent.count({ where: { isActive: true, status: "APPROVED" } }),
    prisma.agent.count({
      where: { OR: [{ isActive: false }, { status: "SUSPENDED" }] },
    }),
    section === "overview"
      ? prisma.agent.count({ where: { isActive: true } })
      : Promise.resolve(0),
    section === "overview"
      ? prisma.agent.count({ where: { isActive: false } })
      : Promise.resolve(0),
    prisma.agent.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.sellerAgentAssignment.count({ where: { status: "ACTIVE" } }),
    prisma.listing.count({ where: { assignedAgentId: { not: null } } }),
    prisma.customerInquiry.count({ where: { assignedAgentId: { not: null } } }),
    canViewPayments
      ? prisma.propertyTransaction.groupBy({
          by: ["transactionType", "status"],
          where: { agentId: { not: null } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    prisma.agent.groupBy({
      by: ["province"],
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 8,
    }),
    section === "overview" && canManageSellers
      ? prisma.sellerAgentAssignment.groupBy({
          by: ["agentId"],
          where: { status: "ACTIVE" },
          _count: { _all: true },
          orderBy: { _count: { id: "desc" } },
          take: 6,
        })
      : Promise.resolve([]),
    section === "overview" && canViewListings
      ? prisma.listing.groupBy({
          by: ["assignedAgentId"],
          where: { assignedAgentId: { not: null } },
          _count: { _all: true },
          orderBy: { _count: { id: "desc" } },
          take: 6,
        })
      : Promise.resolve([]),
    section === "overview" && canViewCustomers
      ? prisma.customerInquiry.groupBy({
          by: ["assignedAgentId"],
          where: { assignedAgentId: { not: null } },
          _count: { _all: true },
          orderBy: { _count: { id: "desc" } },
          take: 6,
        })
      : Promise.resolve([]),
    section === "overview"
      ? prisma.agent.findMany({
          where: { createdAt: { gte: chartStartDate, lt: chartEndDate } },
          select: { createdAt: true, status: true },
        })
      : Promise.resolve([]),
    section === "overview" && canViewPayments
      ? prisma.propertyTransaction.findMany({
          where: {
            agentId: { not: null },
            status: "COMPLETED",
            completedAt: { gte: chartStartDate, lt: chartEndDate },
          },
          select: { completedAt: true, transactionType: true },
        })
      : Promise.resolve([]),
    section === "overview" && canViewPayments
      ? prisma.agentCommission.groupBy({
          by: ["status"],
          _count: { _all: true },
        })
      : Promise.resolve([]),
    prisma.agent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        publicId: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        isActive: true,
        createdAt: true,
        country: true,
        province: true,
        district: true,
        sector: true,
        cell: true,
        village: true,
        referralSource: true,
        kycRecords: canViewKyc
          ? {
              take: 1,
              select: { id: true, status: true, documentType: true },
            }
          : false,
        _count: {
          select: {
            assignments: { where: { status: "ACTIVE" } },
            listings: true,
            customerInquiries: true,
            transactionsAsAgent: { where: { status: "COMPLETED" } },
          },
        },
      },
    }),
  ]);
  const [assignmentSellers, assignmentSellerCount, assignmentAgents] =
    section === "assignment"
    && canManageSellers
      ? await Promise.all([
          prisma.marketplaceUser.findMany({
            where: approvedSellerWhere,
            orderBy: { name: "asc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              assignments: {
                where: { status: "ACTIVE" },
                take: 1,
                select: {
                  agentId: true,
                  assignedAt: true,
                  agent: { select: { id: true, name: true } },
                },
              },
              _count: { select: { listings: true } },
            },
          }),
          prisma.marketplaceUser.count({ where: approvedSellerWhere }),
          prisma.agent.findMany({
            where: { status: "APPROVED", isActive: true },
            orderBy: { name: "asc" },
            select: { id: true, name: true },
          }),
        ])
      : [[], 0, []];
  const agentPerformanceTransactions =
    section === "performance" && canViewPayments && agents.length
      ? await prisma.propertyTransaction.findMany({
          where: {
            agentId: { in: agents.map((agent) => agent.id) },
          },
          select: { agentId: true, transactionType: true, status: true },
        })
      : [];
  const performanceCommissionTotals =
    section === "performance" && canViewPayments && agents.length
      ? await prisma.agentCommission.groupBy({
          by: ["agentId", "status"],
          where: {
            agentId: { in: agents.map((agent) => agent.id) },
            status: { not: "VOID" },
          },
          _sum: { amount: true },
        })
      : [];
  const chartAgentIds = [
    ...new Set([
      ...topAssignmentGroups.map((entry) => entry.agentId),
      ...topListingGroups.map((entry) => entry.assignedAgentId),
      ...topInquiryGroups.map((entry) => entry.assignedAgentId),
    ].filter((id): id is string => Boolean(id))),
  ];
  const chartAgents = chartAgentIds.length
    ? await prisma.agent.findMany({
        where: { id: { in: chartAgentIds } },
        select: { id: true, name: true },
      })
    : [];
  const chartAgentNames = new Map(
    chartAgents.map((agent) => [agent.id, agent.name]),
  );
  const listingWhere = {
    assignedAgentId: { not: null },
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" as const } },
            { assignedAgent: { name: { contains: query, mode: "insensitive" as const } } },
            { seller: { name: { contains: query, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };
  const inquiryWhere = {
    assignedAgentId: { not: null },
    ...(query
      ? {
          OR: [
            { guestName: { contains: query, mode: "insensitive" as const } },
            { guestEmail: { contains: query, mode: "insensitive" as const } },
            { assignedAgent: { name: { contains: query, mode: "insensitive" as const } } },
            { customer: { name: { contains: query, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };
  const matchingAgentIds = query
    ? await prisma.agent.findMany({
        where: { name: { contains: query, mode: "insensitive" } },
        select: { id: true },
        take: 10_000,
      })
    : [];
  const escapedThreadQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const threadWhere = {
    channel: "AGENT",
    ...(query
      ? {
          $or: [
            { subject: { $regex: escapedThreadQuery, $options: "i" } },
            ...(matchingAgentIds.length
              ? [{ agentId: { $in: matchingAgentIds.map(({ id }) => id) } }]
              : []),
          ],
        }
      : {}),
  };
  const commissionWhere = {
    ...(query
      ? {
          OR: [
            { agent: { name: { contains: query, mode: "insensitive" as const } } },
            { transaction: { listing: { title: { contains: query, mode: "insensitive" as const } } } },
          ],
        }
      : {}),
  };
  const auditEventsWhere = {
    resourceType: "agent",
    ...(query
      ? {
          OR: [
            { actorName: { contains: query, mode: "insensitive" as const } },
            { resourceId: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [
    managedListings,
    agentInquiries,
    agentThreadDocuments,
    agentAuditEvents,
    commissions,
  ] = await Promise.all([
      section === "listings" && canViewListings
        ? prisma.listing.findMany({
            where: listingWhere,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
              id: true,
              title: true,
              status: true,
              listingType: true,
              price: true,
              location: true,
              createdAt: true,
              assignedAgent: { select: { id: true, name: true } },
              seller: { select: { id: true, name: true } },
            },
          })
        : [],
      section === "customers" && canViewCustomers
        ? prisma.customerInquiry.findMany({
            where: inquiryWhere,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
              id: true,
              guestName: true,
              guestEmail: true,
              guestPhone: true,
              message: true,
              status: true,
              createdAt: true,
              assignedAgent: { select: { id: true, name: true } },
              customer: { select: { id: true, name: true, email: true, phone: true } },
              listing: { select: { id: true, title: true } },
            },
          })
        : [],
      section === "messages" || section === "support"
        ? canViewMessages
          ? findMongoSupportThreads(threadWhere, {
              skip: (page - 1) * pageSize,
              limit: pageSize,
            })
          : []
        : [],
      section === "audit" && canViewAudit
        ? prisma.adminAuditEvent.findMany({
            where: auditEventsWhere,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
              id: true,
              action: true,
              resourceId: true,
              details: true,
              ipAddress: true,
              userAgent: true,
              createdAt: true,
              actorName: true,
              admin: { select: { name: true } },
            },
          })
        : [],
      section === "commission" && canViewPayments
        ? prisma.agentCommission.findMany({
            where: commissionWhere,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
              id: true,
              rate: true,
              basis: true,
              amount: true,
              status: true,
              paidAt: true,
              paymentNote: true,
              createdAt: true,
              agent: { select: { id: true, name: true } },
              transaction: {
                select: {
                  id: true,
                  transactionType: true,
                  amount: true,
                  status: true,
                  completedAt: true,
                  listing: { select: { id: true, title: true } },
                },
              },
            },
          })
        : [],
    ]);
  const agentThreadSummaries = await getMongoSupportThreadSummaries(
    agentThreadDocuments.map((thread) => thread.id),
  );
  const agentIds = Array.from(
    new Set(
      agentThreadDocuments
        .map((thread) => thread.agentId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const threadAgents = agentIds.length
    ? await prisma.agent.findMany({
        where: { id: { in: agentIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const agentsById = new Map(threadAgents.map((agent) => [agent.id, agent]));
  const agentThreads = agentThreadDocuments.map((thread) => {
    const summary = agentThreadSummaries.get(thread.id);
    return {
      ...thread,
      agent: thread.agentId ? agentsById.get(thread.agentId) ?? null : null,
      messages: summary ? [{ body: summary.latestMessage }] : [],
      _count: { messages: summary?.messageCount ?? 0 },
    };
  });
  const sectionRecordCount =
    section === "assignment"
      ? assignmentSellerCount
      : section === "listings"
        ? canViewListings
          ? await prisma.listing.count({ where: listingWhere })
          : 0
        : section === "customers"
          ? canViewCustomers
            ? await prisma.customerInquiry.count({ where: inquiryWhere })
            : 0
          : section === "messages" || section === "support"
            ? canViewMessages
              ? await countMongoSupportThreads(threadWhere)
              : 0
            : section === "audit"
              ? canViewAudit
                  ? await prisma.adminAuditEvent.count({
                      where: auditEventsWhere,
                    })
                : 0
              : section === "commission"
                ? canViewPayments
                  ? await prisma.agentCommission.count({ where: commissionWhere })
                  : 0
                : totalCount;
  const sectionPageCount = Math.max(1, Math.ceil(sectionRecordCount / pageSize));
  const sectionCurrentPage = Math.min(page, sectionPageCount);
  const sectionNotice =
    section === "assignment" && !canManageSellers
      ? "You do not have permission to change seller assignments."
      : section === "listings" && !canViewListings
        ? "You do not have permission to view managed listings."
        : section === "customers" && !canViewCustomers
          ? "You do not have permission to view customer interactions."
          : section === "performance" && (!canViewPayments || !canViewCustomers)
            ? "You do not have permission to view all customer and transaction performance metrics."
          : section === "messages" && !canViewMessages
      ? "You do not have permission to view agent messages."
      : section === "support" && !canViewMessages
        ? "You do not have permission to view agent support requests."
        : section === "audit" && !canViewAudit
          ? "You do not have permission to view agent audit history."
          : section === "commission" && !canViewPayments
            ? "You do not have permission to view agent commissions."
            : null;
  const dedicatedSections: AgentSection[] = [
    "assignment",
    "listings",
    "customers",
    "messages",
    "support",
    "audit",
    "commission",
  ];
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, pageCount);
  const agentStatusSlices: DonutSlice[] = agentStatuses.map((status) => ({
    label: statusLabels[status],
    count:
      agentStatusCounts.find((entry) => entry.status === status)?._count._all ??
      0,
    color: agentChartColors[status],
  }));
  const accountActivitySlices: DonutSlice[] = [
    { label: "Active accounts", count: enabledAccountCount, color: "#80c813" },
    { label: "Inactive accounts", count: disabledAccountCount, color: "#f59e0b" },
  ];
  const commissionStatusColors: Record<string, string> = {
    PENDING: "#f2cb19",
    APPROVED: "#1768ac",
    PAID: "#80c813",
    VOID: "#ef4444",
  };
  const commissionStatusSlices: DonutSlice[] = commissionStatusGroups.map(
    (group) => ({
      label: humanize(group.status),
      count: group._count._all,
      color: commissionStatusColors[group.status] ?? "#94a3b8",
    }),
  );
  const completedSalesCount =
    transactionGroups.find(
      (entry) =>
        entry.transactionType === "SALE" && entry.status === "COMPLETED",
    )?._count._all ?? 0;
  const completedRentalsCount =
    transactionGroups.find(
      (entry) =>
        entry.transactionType === "RENT" && entry.status === "COMPLETED",
    )?._count._all ?? 0;
  const rejectedCount =
    agentStatusCounts.find((entry) => entry.status === "REJECTED")?._count._all ??
    0;
  const performanceByAgent = new Map<
    string,
    { sales: number; rentals: number; unfinished: number }
  >();
  for (const transaction of agentPerformanceTransactions) {
    if (!transaction.agentId) continue;
    const metrics = performanceByAgent.get(transaction.agentId) ?? {
      sales: 0,
      rentals: 0,
      unfinished: 0,
    };
    if (transaction.status === "COMPLETED" && transaction.transactionType === "SALE") metrics.sales += 1;
    if (transaction.status === "COMPLETED" && transaction.transactionType === "RENT") metrics.rentals += 1;
    if (["PENDING", "FAILED", "CANCELLED"].includes(transaction.status)) metrics.unfinished += 1;
    performanceByAgent.set(transaction.agentId, metrics);
  }
  const commissionsByAgent = new Map<
    string,
    { earned: number; paid: number }
  >();
  for (const commission of performanceCommissionTotals) {
    const totals = commissionsByAgent.get(commission.agentId) ?? {
      earned: 0,
      paid: 0,
    };
    const amount = Number(commission._sum.amount ?? 0);
    totals.earned += amount;
    if (commission.status === "PAID") totals.paid += amount;
    commissionsByAgent.set(commission.agentId, totals);
  }
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    timeZone: "UTC",
  });
  const chartMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(
      Date.UTC(chartNow.getUTCFullYear(), chartNow.getUTCMonth() - 5 + index, 1),
    );
    return {
      key: date.toISOString().slice(0, 7),
      label: monthFormatter.format(date),
    };
  });
  const monthlyRegistrationCounts = new Map<string, number[]>();
  const monthlyTransactionCounts = new Map<string, number[]>();
  for (const month of chartMonths) {
    monthlyRegistrationCounts.set(month.key, Array.from({ length: agentStatuses.length }, () => 0));
    monthlyTransactionCounts.set(month.key, [0, 0]);
  }
  for (const agent of monthlyAgentRegistrations) {
    const counts = monthlyRegistrationCounts.get(
      agent.createdAt.toISOString().slice(0, 7),
    );
    const statusIndex = agentStatuses.indexOf(agent.status);
    if (counts && statusIndex >= 0) {
      counts[statusIndex] = (counts[statusIndex] ?? 0) + 1;
    }
  }
  for (const transaction of recentCompletedTransactions) {
    if (!transaction.completedAt) continue;
    const counts = monthlyTransactionCounts.get(
      transaction.completedAt.toISOString().slice(0, 7),
    );
    const transactionIndex =
      transaction.transactionType === "SALE"
        ? 0
        : transaction.transactionType === "RENT"
          ? 1
          : -1;
    if (counts && transactionIndex >= 0) {
      counts[transactionIndex] = (counts[transactionIndex] ?? 0) + 1;
    }
  }
  const monthlyRegistrationItems = chartMonths.map((month) => ({
    label: month.label,
    values:
      monthlyRegistrationCounts.get(month.key) ??
      Array.from({ length: agentStatuses.length }, () => 0),
  }));
  const monthlyRegistrationSeries = agentStatuses.map((status) => ({
    label: statusLabels[status],
    color: agentChartColors[status],
  }));
  const monthlyTransactionItems = chartMonths.map((month) => ({
    label: month.label,
    values: monthlyTransactionCounts.get(month.key) ?? [0, 0],
  }));
  const monthlyTransactionSeries = [
    { label: "Sales", color: "#1768ac" },
    { label: "Rentals", color: "#16a34a" },
  ];
  const assignmentChartItems = topAssignmentGroups.length
    ? topAssignmentGroups.map((entry) => ({
        label: chartAgentNames.get(entry.agentId) ?? "Agent",
        value: entry._count._all,
        color: "#8b5cf6",
      }))
    : [{ label: "No active assignments", value: 0, color: "#8b5cf6" }];
  const performanceChartItems = agents.slice(0, 6).map((agent) => {
    const metrics = performanceByAgent.get(agent.id) ?? {
      sales: 0,
      rentals: 0,
      unfinished: 0,
    };
    return { label: agent.name, values: [metrics.sales, metrics.rentals] };
  });
  const provinceChartItems = provinceGroups.length
    ? provinceGroups.map((entry) => ({
        label: entry.province ?? "Not provided",
        value: entry._count._all,
        color: "#1768ac",
      }))
    : [{ label: "No recorded locations", value: 0, color: "#1768ac" }];
  const managedListingChartItems = topListingGroups.length
    ? topListingGroups.map((entry) => ({
        label: entry.assignedAgentId
          ? chartAgentNames.get(entry.assignedAgentId) ?? "Agent"
          : "Unassigned",
        value: entry._count._all,
        color: "#16a34a",
      }))
    : [{ label: "No managed listings", value: 0, color: "#16a34a" }];
  const customerAssistanceChartItems = topInquiryGroups.length
    ? topInquiryGroups.map((entry) => ({
        label: entry.assignedAgentId
          ? chartAgentNames.get(entry.assignedAgentId) ?? "Agent"
          : "Unassigned",
        value: entry._count._all,
        color: "#8b5cf6",
      }))
    : [{ label: "No recorded inquiries", value: 0, color: "#8b5cf6" }];

  function pageHref(nextPage: number) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (statusFilterReview) search.set("status", "REVIEW");
    else if (selectedStatus) search.set("status", selectedStatus);
    if (statusFilterAll) search.set("status", "ALL");
    if (section !== "all") search.set("section", section);
    search.set("page", String(nextPage));
    return `/admin/agents?${search.toString()}`;
  }

  return (
    <AdminShell
      active="agents"
      currentSubsection={section}
      adminName={admin.name}
      breadcrumb="ILS Admin / Agents"
      title="Agent Management"
    >
      {sectionNotice ? (
        <section
          aria-live="polite"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">
            {agentSectionLabels[section]}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {sectionNotice}
          </p>
        </section>
      ) : null}
      {!sectionNotice ? (
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            {agentSectionLabels[section]}
          </h2>
        </div>
      ) : null}
      <div
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-6"
        hidden={Boolean(sectionNotice) || section !== "overview"}
      >
        {[
          {
            label: "Total agents",
            value: agentCount,
            icon: "users" as const,
            tone: "blue" as const,
          },
          {
            label: "Waiting for review",
            value: pendingCount,
            icon: "clock" as const,
            tone: "yellow" as const,
          },
          {
            label: "Shortlisted",
            value: shortlistedCount,
            icon: "check" as const,
            tone: "blue" as const,
          },
          {
            label: "Approved agents",
            value: approvedCount,
            icon: "check" as const,
            tone: "green" as const,
          },
          {
            label: "Rejected agents",
            value: rejectedCount,
            icon: "clock" as const,
            tone: "yellow" as const,
          },
          {
            label: "Active agents",
            value: activeCount,
            icon: "check" as const,
            tone: "green" as const,
          },
          {
            label: "Inactive agents",
            value: inactiveCount,
            icon: "clock" as const,
            tone: "yellow" as const,
          },
          {
            label: "Sellers assigned",
            value: activeAssignmentCount,
            icon: "users" as const,
            tone: "violet" as const,
          },
          {
            label: "Managed listings",
            value: managedListingCount,
            icon: "home" as const,
            tone: "blue" as const,
          },
          {
            label: "Customer inquiries",
            value: inquiryCount,
            icon: "users" as const,
            tone: "violet" as const,
          },
          {
            label: "Successful sales",
            value: completedSalesCount,
            icon: "check" as const,
            tone: "green" as const,
          },
          {
            label: "Successful rentals",
            value: completedRentalsCount,
            icon: "home" as const,
            tone: "blue" as const,
          },
        ]
          .filter(
            (item) =>
              (item.label !== "Sellers assigned" || canManageSellers) &&
              (item.label !== "Managed listings" || canViewListings) &&
              (item.label !== "Customer inquiries" || canViewCustomers) &&
              (!["Successful sales", "Successful rentals"].includes(item.label) ||
                canViewPayments),
          )
          .map((item) => (
          <AdminStatCard {...item} key={item.label} />
          ))}
      </div>

      <section
        aria-label="Agent overview charts"
        className="mt-6 grid gap-5 xl:grid-cols-2"
        hidden={Boolean(sectionNotice) || section !== "overview"}
      >
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
          <div className="mb-6">
            <h3 className="text-base font-bold text-slate-900">
              Agent registration status
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Pending, approved, rejected, and suspended agent profiles
            </p>
          </div>
          <AdminDonutChart centerLabel="agents" slices={agentStatusSlices} />
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
          <div className="mb-6">
            <h3 className="text-base font-bold text-slate-900">
              Agent account activity
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Enabled and inactive agent accounts
            </p>
          </div>
          <AdminDonutChart
            centerLabel="accounts"
            slices={accountActivitySlices}
          />
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
          <div className="mb-5">
            <h3 className="text-base font-bold text-slate-900">Agents by province</h3>
            <p className="mt-1 text-xs text-slate-500">
              Location recorded in agent profiles
            </p>
          </div>
          <AdminBarChart items={provinceChartItems} />
        </article>
        {canManageSellers ? (
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                Active seller assignments by agent
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Agents with the most current seller assignments
              </p>
            </div>
            <AdminBarChart items={assignmentChartItems} />
          </article>
        ) : null}
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
          <div className="mb-5">
            <h3 className="text-base font-bold text-slate-900">
              Monthly agent registrations
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              New agent profiles over the last six months by current status
            </p>
          </div>
          <AdminGroupedBarChart
            items={monthlyRegistrationItems}
            series={monthlyRegistrationSeries}
          />
        </article>
        {canViewListings ? (
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                Listings managed by agents
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Agents with the most assigned listings
              </p>
            </div>
            <AdminBarChart items={managedListingChartItems} />
          </article>
        ) : null}
        {canViewCustomers ? (
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                Customer inquiries by agent
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Agents handling the most customer inquiries
              </p>
            </div>
            <AdminBarChart items={customerAssistanceChartItems} />
          </article>
        ) : null}
        {canViewPayments ? (
          <>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-6">
                <h3 className="text-base font-bold text-slate-900">
                  Completed sales and rentals
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Completed transactions handled by agents
                </p>
              </div>
              <AdminDonutChart
                centerLabel="completed"
                slices={[
                  { label: "Sales", count: completedSalesCount, color: "#1768ac" },
                  { label: "Rentals", count: completedRentalsCount, color: "#16a34a" },
                ]}
              />
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
              <div className="mb-6">
                <h3 className="text-base font-bold text-slate-900">
                  Agent commission status
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Pending, approved, paid, and void commission records
                </p>
              </div>
              <AdminDonutChart
                centerLabel="commissions"
                slices={commissionStatusSlices}
              />
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  Completed sales and rentals by month
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Agent-managed completed transactions over the last six months
                </p>
              </div>
              <AdminGroupedBarChart
                items={monthlyTransactionItems}
                series={monthlyTransactionSeries}
              />
            </article>
          </>
        ) : null}
      </section>

      {section === "performance" && !sectionNotice ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Completed sales and rentals by agent</h2>
          {performanceChartItems.length ? (
            <div className="mt-5">
              <AdminGroupedBarChart
                items={performanceChartItems}
                series={[
                  { label: "Sales", color: "#1768ac" },
                  { label: "Rentals", color: "#16a34a" },
                ]}
              />
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">No agent records match this search.</p>}
        </section>
      ) : null}

      {section === "location" && !sectionNotice ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Agents by province</h2>
          <p className="mt-1 text-sm text-slate-500">Based on the province recorded in each agent profile.</p>
          <div className="mt-5"><AdminBarChart items={provinceChartItems} /></div>
        </section>
      ) : null}

      {dedicatedSections.includes(section) ? (
        <form
          action="/admin/agents"
          className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
          method="get"
        >
          <input name="section" type="hidden" value={section} />
          <label className="sr-only" htmlFor="agent-section-search">Search records</label>
          <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm" defaultValue={query} id="agent-section-search" maxLength={100} name="q" placeholder={section === "assignment" ? "Search approved sellers" : "Search records"} type="search" />
          <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]" type="submit">Search</button>
        </form>
      ) : null}

      {section === "assignment" && !sectionNotice ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-5 sm:px-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Seller–Agent assignments
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Assign or replace an approved agent. Previous assignments remain in the seller record.
              </p>
            </div>
            <span className="text-sm text-slate-500">
              {assignmentSellerCount.toLocaleString()} approved sellers
            </span>
          </div>
          {assignmentSellers.length ? (
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[900px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 sm:px-6">Seller</th>
                    <th className="px-4 py-3.5">Current agent</th>
                    <th className="px-4 py-3.5">Listings</th>
                    <th className="px-4 py-3.5">Assigned since</th>
                    <th className="px-5 py-3.5 sm:px-6">Change assignment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignmentSellers.map((seller) => {
                    const assignment = seller.assignments[0];
                    return (
                      <tr className="align-top hover:bg-blue-50/40" key={seller.id}>
                        <td className="px-5 py-4 sm:px-6">
                          <Link
                            className="text-sm font-semibold text-[#1768ac] hover:underline"
                            href={`/admin/sellers/${seller.id}`}
                          >
                            {seller.name}
                          </Link>
                          <span className="mt-1 block text-xs text-slate-500">
                            {seller.email ?? seller.phone ?? "No contact"}
                          </span>
                          <Link
                            className="mt-1 inline-block text-xs font-semibold text-slate-500 hover:text-[#1768ac]"
                            href={`/admin/sellers/${seller.id}`}
                          >
                            View assignment history
                          </Link>
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-700">
                          {assignment?.agent ? (
                            <Link
                              className="font-semibold text-[#1768ac] hover:underline"
                              href={`/admin/agents/${assignment.agent.id}`}
                            >
                              {assignment.agent.name}
                            </Link>
                          ) : (
                            <span className="text-slate-500">Not assigned</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                          {seller._count.listings.toLocaleString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-500">
                          {assignment ? formatDate(assignment.assignedAt) : "—"}
                        </td>
                        <td className="px-5 py-4 sm:px-6">
                          <SellerAssignmentForm
                            agents={assignmentAgents}
                            currentAgentId={assignment?.agentId ?? null}
                            disabled={false}
                            sellerId={seller.id}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-12 text-center text-sm text-slate-500">
              No approved sellers match this search.
            </p>
          )}
          {sectionPageCount > 1 ? (
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-sm sm:px-6">
              <span className="text-slate-500">Page {sectionCurrentPage} of {sectionPageCount}</span>
              <div className="flex gap-2">
                {sectionCurrentPage > 1 ? <Link className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50" href={pageHref(sectionCurrentPage - 1)}>Previous</Link> : null}
                {sectionCurrentPage < sectionPageCount ? <Link className="rounded-lg bg-[#073b70] px-3 py-2 font-semibold text-white hover:bg-[#0b4d8c]" href={pageHref(sectionCurrentPage + 1)}>Next</Link> : null}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {section === "listings" && !sectionNotice ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">Listings managed by agents</h2>
            <p className="mt-1 text-sm text-slate-500">{managedListingCount.toLocaleString()} listings currently have an assigned agent.</p>
          </div>
          {managedListings.length ? (
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[900px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr><th className="px-5 py-3.5 sm:px-6">Listing</th><th className="px-4 py-3.5">Seller</th><th className="px-4 py-3.5">Agent</th><th className="px-4 py-3.5">Type / Price</th><th className="px-4 py-3.5">Location</th><th className="px-5 py-3.5 sm:px-6">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {managedListings.map((listing) => (
                    <tr className="hover:bg-blue-50/40" key={listing.id}>
                      <td className="px-5 py-4 sm:px-6"><Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/listings/${listing.id}`}>{listing.title}</Link><span className="mt-1 block text-xs text-slate-500">{formatDate(listing.createdAt)}</span></td>
                      <td className="px-4 py-4 text-sm text-slate-700">{listing.seller?.name ?? "Not linked"}</td>
                      <td className="px-4 py-4 text-sm text-slate-700">{listing.assignedAgent ? <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/agents/${listing.assignedAgent.id}`}>{listing.assignedAgent.name}</Link> : "—"}</td>
                      <td className="px-4 py-4 text-sm text-slate-700">{listing.listingType ? humanize(listing.listingType) : "—"}{listing.price ? <span className="mt-1 block text-xs text-slate-500">{formatMoney(listing.price)}</span> : null}</td>
                      <td className="px-4 py-4 text-sm text-slate-600">{listing.location ?? "—"}</td>
                      <td className="px-5 py-4 sm:px-6"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{humanize(listing.status)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-12 text-center text-sm text-slate-500">No agent-managed listings found.</p>}
        </section>
      ) : null}

      {section === "customers" && !sectionNotice ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">Customer inquiries handled by agents</h2>
            <p className="mt-1 text-sm text-slate-500">{inquiryCount.toLocaleString()} assigned inquiries.</p>
          </div>
          {agentInquiries.length ? (
            <div className="divide-y divide-slate-100">
              {agentInquiries.map((inquiry) => {
                const customerName = inquiry.customer?.name ?? inquiry.guestName ?? "Guest customer";
                return (
                  <article className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:px-6" key={inquiry.id}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {inquiry.customer ? <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/customers/${inquiry.customer.id}`}>{customerName}</Link> : <span className="text-sm font-semibold text-slate-800">{customerName}</span>}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{humanize(inquiry.status)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{inquiry.customer?.email ?? inquiry.guestEmail ?? "No email"} · {inquiry.customer?.phone ?? inquiry.guestPhone ?? "No phone"} · {formatDate(inquiry.createdAt)}</p>
                      <p className="mt-2 text-sm leading-5 text-slate-700">{inquiry.message}</p>
                      <p className="mt-2 text-xs text-slate-500">Agent: {inquiry.assignedAgent?.name ?? "Not assigned"} · Listing: {inquiry.listing?.title ?? "Not linked"}</p>
                    </div>
                    {inquiry.listing ? <Link className="self-start rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1768ac] hover:bg-blue-50" href={`/admin/listings/${inquiry.listing.id}`}>View listing</Link> : null}
                  </article>
                );
              })}
            </div>
          ) : <p className="px-5 py-12 text-center text-sm text-slate-500">No assigned customer inquiries yet.</p>}
        </section>
      ) : null}

      {(section === "messages" || section === "support") && !sectionNotice ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">{section === "messages" ? "Agent conversations" : "Agent support requests"}</h2>
            <p className="mt-1 text-sm text-slate-500">Conversation history and latest message are shown from saved support threads.</p>
          </div>
          {agentThreads.length ? (
            <div className="divide-y divide-slate-100">
              {agentThreads.map((thread) => (
                <article className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 sm:px-6" key={thread.id}>
                  <div className="min-w-0 flex-1">
                    <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/messages/${thread.id}`}>{thread.subject}</Link>
                    <p className="mt-1 text-xs text-slate-500">{thread.agent?.name ?? "Agent not linked"}{thread.agent?.email ? ` · ${thread.agent.email}` : ""} · {humanize(thread.status)} · {thread._count.messages} messages</p>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-700">{thread.messages[0]?.body ?? "No messages yet."}</p>
                    <p className="mt-1 text-xs text-slate-400">Updated {formatDate(thread.updatedAt)}</p>
                  </div>
                  <ViewRecordLink href={`/admin/messages/${thread.id}`} label="agent conversation" />
                </article>
              ))}
            </div>
          ) : <p className="px-5 py-12 text-center text-sm text-slate-500">No agent conversations have been recorded.</p>}
        </section>
      ) : null}

      {section === "audit" && !sectionNotice ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Agent audit trail</h2>
          <p className="mt-1 text-xs text-slate-500">Registration, sign-in, and status events include IP/browser data and the agent-reported work location where available. Device geolocation is not collected.</p>
          {agentAuditEvents.length ? (
            <ol className="mt-4 divide-y divide-slate-100">
              {agentAuditEvents.map((event) => (
                <li className="py-3 first:pt-0 last:pb-0" key={event.id}>
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{humanize(event.action)}</p>
                    <time className="text-xs text-slate-500">{formatDate(event.createdAt)}</time>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{event.actorName ?? event.admin?.name ?? "System"} · Record {event.resourceId ?? "—"}</p>
                  {event.details ? <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{JSON.stringify(event.details)}</pre> : null}
                  {event.ipAddress ? <p className="mt-1 text-xs text-slate-500">IP {event.ipAddress}</p> : null}
                  {event.userAgent ? <p className="mt-1 break-all text-xs text-slate-400">{event.userAgent}</p> : null}
                </li>
              ))}
            </ol>
          ) : <p className="mt-4 text-sm text-slate-500">No agent activity has been logged yet.</p>}
        </section>
      ) : null}

      {section === "commission" && !sectionNotice ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
            <h2 className="text-base font-bold text-slate-900">Agent commissions</h2>
            <p className="mt-1 text-sm text-slate-500">Commission is recorded for completed transactions using the configured rate and basis.</p>
          </div>
          {commissions.length ? (
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[900px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500"><tr><th className="px-5 py-3.5 sm:px-6">Agent / Transaction</th><th className="px-4 py-3.5">Listing</th><th className="px-4 py-3.5">Transaction</th><th className="px-4 py-3.5">Rate / Basis</th><th className="px-4 py-3.5">Commission</th><th className="px-5 py-3.5 sm:px-6">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {commissions.map((commission) => (
                    <tr className="hover:bg-blue-50/40" key={commission.id}>
                      <td className="px-5 py-4 sm:px-6">
                        <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/agents/${commission.agent.id}`}>
                          {commission.agent.name}
                        </Link>
                        <span className="mt-1 block text-xs text-slate-500">
                          Transaction {commission.transaction.id}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        {commission.transaction.listing.title}
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        {humanize(commission.transaction.transactionType)} · {formatMoney(commission.transaction.amount)}
                        <span className="mt-1 block text-xs text-slate-500">
                          {commission.transaction.completedAt
                            ? formatDate(commission.transaction.completedAt)
                            : humanize(commission.transaction.status)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">
                        {commission.rate.toString()}%
                        <span className="mt-1 block text-xs text-slate-500">
                          {humanize(commission.basis)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-800">
                        {formatMoney(commission.amount)}
                      </td>
                      <td className="px-5 py-4 sm:px-6">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {humanize(commission.status)}
                        </span>
                        {commission.paidAt ? (
                          <span className="mt-1 block text-xs text-slate-500">
                            Paid {formatDate(commission.paidAt)}
                          </span>
                        ) : null}
                        {commission.paymentNote ? (
                          <p className="mt-1 max-w-xs text-xs text-slate-500">
                            Payment note: {commission.paymentNote}
                          </p>
                        ) : null}
                        <AgentCommissionActions
                          commissionId={commission.id}
                          status={commission.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-12 text-center text-sm text-slate-500">No commission records have been generated.</p>}
        </section>
      ) : null}

      {dedicatedSections.includes(section) && section !== "assignment" ? (
        <PageNavigation
          href={pageHref}
          page={sectionCurrentPage}
          pageCount={sectionPageCount}
        />
      ) : null}

      <section
        className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        hidden={Boolean(sectionNotice) || section === "overview" || dedicatedSections.includes(section)}
      >
        <div className="border-b border-slate-200 px-5 pt-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {section === "registration"
                  ? "Registration queue"
                  : section === "assignment"
                    ? "Agents with active assignments"
                    : section === "listings"
                      ? "Agents managing listings"
                      : section === "performance"
                        ? "Recorded agent activity"
                        : section === "all-info"
                          ? "Complete agent information"
                          : "Registered agents"}
              </h2>
            </div>
            <span className="text-sm text-slate-500">
              {totalCount.toLocaleString()} records
            </span>
          </div>
        </div>

        <form
          action="/admin/agents"
          className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"
          method="get"
        >
          {section !== "all" ? (
            <input name="section" type="hidden" value={section} />
          ) : null}
          <label className="sr-only" htmlFor="agent-search">
            Search agents
          </label>
          <input
            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm"
            defaultValue={query}
            id="agent-search"
            maxLength={100}
            name="q"
            placeholder="Search name, phone or email"
            type="search"
          />
          <label className="sr-only" htmlFor="agent-status-filter">Filter by status</label>
          <select
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            defaultValue={
              statusFilterReview
                ? "REVIEW"
                : selectedStatus ??
                  (section === "all" && !statusFilterAll
                    ? "APPROVED"
                    : "ALL")
            }
            id="agent-status-filter"
            name="status"
          >
            <option value="ALL">All statuses</option>
            <option value="REVIEW">Waiting &amp; shortlisted</option>
            {agentStatuses.map((status) => (
              <option key={status} value={status}>{statusLabels[status]}</option>
            ))}
          </select>
          <button
            className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white transition hover:bg-[#0b4d8c]"
            type="submit"
          >
            Search
          </button>
        </form>

        {agents.length > 0 ? (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className={`admin-data-table w-full text-left ${section === "performance" ? "min-w-[1550px]" : "min-w-[980px]"}`}>
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 sm:px-6">Agent</th>
                    {canManageSellers ? <th className="px-4 py-3.5">Sellers</th> : null}
                    <th className="px-4 py-3.5">Listings</th>
                    {section === "performance" ? (
                      <>
                        <th className="px-4 py-3.5">Inquiries</th>
                        <th className="px-4 py-3.5">Sales</th>
                        <th className="px-4 py-3.5">Rentals</th>
                        <th className="px-4 py-3.5">Pending / failed / cancelled</th>
                        <th className="px-4 py-3.5">Commission earned</th>
                        <th className="px-4 py-3.5">Commission paid</th>
                      </>
                    ) : null}
                    <th className="px-4 py-3.5">Registered</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 sm:px-6">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {agents.map((agent) => (
                    <tr
                      className="align-top transition-colors hover:bg-blue-50/40"
                      key={agent.id}
                    >
                      <td className="px-5 py-4 sm:px-6">
                        <Link
                          className="text-sm font-semibold text-[#1768ac] hover:underline"
                          href={`/admin/agents/${agent.id}`}
                        >
                          {agent.name}
                        </Link>
                        <span className="mt-1 block text-xs text-slate-500">
                          {agent.email ?? "No email"}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {agent.phone ?? "No phone"}
                        </span>
                        <span className="mt-1 block truncate text-[11px] text-slate-400">
                          ID: {agent.publicId}
                        </span>
                        {section === "location" || section === "all-info" ? (
                          <span className="mt-1 block text-xs text-slate-500">
                            {[agent.country, agent.province, agent.district, agent.sector, agent.cell, agent.village]
                              .filter(Boolean)
                              .join(" · ") || "Work location not provided"}
                          </span>
                        ) : null}
                        {section === "all-info" && agent.referralSource ? (
                          <span className="mt-1 block text-xs text-slate-500">
                            Referred by: {agent.referralSource}
                          </span>
                        ) : null}
                        {section === "all-info" && canViewKyc ? (
                          agent.kycRecords[0] ? (
                            <Link
                              className="mt-1 inline-block text-xs font-semibold text-[#1768ac] hover:underline"
                              href={`/admin/kyc/${agent.kycRecords[0].id}`}
                            >
                              KYC: {humanize(agent.kycRecords[0].status)}
                            </Link>
                          ) : (
                            <span className="mt-1 block text-xs text-slate-500">
                              KYC not submitted
                            </span>
                          )
                        ) : null}
                      </td>
                      {canManageSellers ? (
                        <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                          {agent._count.assignments.toLocaleString()}
                        </td>
                      ) : null}
                      <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                        {agent._count.listings.toLocaleString()}
                      </td>
                      {section === "performance" ? (
                        <>
                          <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                            {agent._count.customerInquiries.toLocaleString()}
                          </td>
                          <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                            {(performanceByAgent.get(agent.id)?.sales ?? 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                            {(performanceByAgent.get(agent.id)?.rentals ?? 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                            {(performanceByAgent.get(agent.id)?.unfinished ?? 0).toLocaleString()}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold text-slate-700">
                            {formatMoney(commissionsByAgent.get(agent.id)?.earned ?? 0)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold text-slate-700">
                            {formatMoney(commissionsByAgent.get(agent.id)?.paid ?? 0)}
                          </td>
                        </>
                      ) : null}
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-500">
                        {formatDate(agent.createdAt)}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[agent.status]}`}
                        >
                          {statusLabels[agent.status]}
                        </span>
                      </td>
                      <td className="min-w-[220px] px-5 py-4 sm:px-6">
                        <div className="flex items-start gap-2">
                          {section === "registration" &&
                          (agent.status === "PENDING" ||
                            agent.status === "SHORTLISTED") ? (
                            <Link
                              className="rounded-lg border border-[#1768ac] px-2.5 py-1.5 text-xs font-semibold text-[#1768ac] hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100"
                              href={`/admin/agents/${agent.id}`}
                            >
                              Review
                            </Link>
                          ) : null}
                          <ViewRecordLink
                            href={`/admin/agents/${agent.id}`}
                            label="agent"
                          />
                          <AgentStatusActions
                            agentId={agent.id}
                            status={agent.status}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-sm sm:px-6">
              <p className="text-slate-500">
                Page {currentPage} of {pageCount}
              </p>
              <div className="flex gap-2">
                {currentPage > 1 ? (
                  <Link
                    className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                    href={pageHref(currentPage - 1)}
                  >
                    Previous
                  </Link>
                ) : null}
                {currentPage < pageCount ? (
                  <Link
                    className="rounded-lg bg-[#073b70] px-3 py-2 font-semibold text-white hover:bg-[#0b4d8c]"
                    href={pageHref(currentPage + 1)}
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          <div className="px-5 py-14 text-center sm:px-6">
            <p className="text-sm font-semibold text-slate-700">
              No agents found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Agents who register will appear here.
            </p>
          </div>
        )}
      </section>
    </AdminShell>
  );
}

export default function AgentsPage(props: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading agent management…
        </main>
      }
    >
      <AgentManagement searchParams={props.searchParams} />
    </Suspense>
  );
}
