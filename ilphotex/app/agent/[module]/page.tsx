import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { cookies } from "next/headers";
import AdminStatCard from "@/app/admin/admin-stat-card";
import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import AgentListingCharts from "../listing-charts";
import SellerManagementCharts from "../seller-management-charts";
import CustomerManagementCharts from "../customer-management-charts";
import AgentDealCharts from "../deal-charts";
import AgentBalanceCharts from "../balance-charts";
import AgentMessageCharts from "../message-charts";
import AgentNotificationCharts from "../notification-charts";
import AgentProfileCharts from "../profile-charts";
import AgentSettingsCharts from "../settings-charts";
import AgentShell from "../agent-shell";
import {
  AgentDataTable,
  AgentPagination,
  AgentSearchForm,
  type AgentSearchFilter,
  type AgentDataRow,
} from "../agent-ui";
import { agentDefaultSections, agentSubNavigation, type AgentSection } from "../agent-navigation";
import { requireApprovedAgent } from "@/lib/agent-dashboard-auth";
import { getPrisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import {
  countMongoSupportThreads,
  findMongoSupportMessageThreadIds,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
  listMongoSupportMessageThreadIds,
} from "@/lib/mongo-support";
import KycUploadForm from "@/app/account/kyc-upload-form";
import { FollowUpScheduler } from "../follow-up-controls";
import {
  AgentNotificationPreferencesForm,
  AgentPasswordForm,
  AgentProfileForm,
  AgentProfilePhotoUpload,
  AgentSessionRevokeButton,
  AgentTwoFactorForm,
} from "../profile-settings-forms";
import AgentProfileChangeRequestForm from "../profile-change-request-form";
import AgentSellerAssignmentRequestForm from "../seller-assignment-request-form";
import AgentMessageCenter, {
  type AgentMessageConversation,
} from "@/app/seller/agent-message-center";
import {
  DealSubmissionForm,
  type DealInquiryOption,
} from "../deal-form";
import { AGENT_SESSION_COOKIE } from "@/lib/account-auth";
import { hashSessionToken } from "@/lib/admin-auth";
import SupportWhatsAppChooser from "@/app/support-whatsapp-chooser";
import { getSupportContactOptionsForRole } from "@/lib/support-contact-options";
import {
  getAgentListingAnalytics,
  type AgentListingChartsData,
} from "../listing-analytics";
import {
  getAgentSellerAnalytics,
  type AgentSellerAnalytics,
} from "../seller-analytics";
import {
  getAgentCustomerAnalytics,
  type AgentCustomerAnalytics,
} from "../customer-analytics";
import {
  getAgentDealAnalytics,
  type AgentDealAnalytics,
} from "../deal-analytics";
import {
  getAgentBalanceAnalytics,
  type AgentBalanceAnalytics,
} from "../balance-analytics";
import {
  getAgentMessageAnalytics,
  type AgentMessageAnalytics,
} from "../message-analytics";
import {
  getAgentNotificationAnalytics,
  type AgentNotification,
  type AgentNotificationAnalytics,
  type AgentNotificationKind,
} from "../notification-analytics";
import {
  getAgentProfileAnalytics,
  type AgentProfileAnalytics,
} from "../profile-analytics";
import {
  getAgentSettingsAnalytics,
  type AgentSettingsAnalytics,
} from "../settings-analytics";

type Props = {
  params: Promise<{ module: string }>;
  searchParams: Promise<{
    page?: string;
    q?: string;
    section?: string;
    category?: string;
    type?: string;
  }>;
};

const pageSize = 25;
const dateFormatter = new Intl.DateTimeFormat("en-RW", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Kigali",
});
const amountFormatter = new Intl.NumberFormat("en-RW", {
  maximumFractionDigits: 0,
});
function isAgentModule(value: string): value is Exclude<AgentSection, "overview"> {
  return (
    value !== "overview" &&
    Object.prototype.hasOwnProperty.call(agentSubNavigation, value)
  );
}

function safeDate(value: Date | null | undefined) {
  return value ? dateFormatter.format(value) : "Not recorded";
}

function amount(value: Prisma.Decimal | null | undefined) {
  return value ? `RWF ${amountFormatter.format(Number(value))}` : "Not recorded";
}

const profileChangeFieldLabels: Record<string, string> = {
  email: "Email",
  country: "Country",
  province: "Province",
  district: "District",
  sector: "Sector",
  cell: "Cell",
  village: "Village",
  referralSource: "Registration source",
  latitude: "Latitude",
  longitude: "Longitude",
};

function requestChangeSummaries(value: Prisma.JsonValue) {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return [];
  }
  return Object.entries(value)
    .filter(([key]) =>
      Object.prototype.hasOwnProperty.call(profileChangeFieldLabels, key),
    )
    .map(([key, fieldValue]) => ({
      label: profileChangeFieldLabels[key],
      value:
        typeof fieldValue === "string" || typeof fieldValue === "number"
          ? String(fieldValue)
          : "",
    }));
}

function makeRow(
  module: string,
  id: string,
  name: string,
  values: (string | null | undefined)[],
): AgentDataRow {
  return {
    id,
    href: `/agent/${module}/${encodeURIComponent(id)}`,
    name,
    values: values.map((value) => value || "—"),
  };
}

async function AgentModulePage({ params, searchParams }: Props) {
  const agent = await requireApprovedAgent();
  const [{ module }, query] = await Promise.all([params, searchParams]);
  if (!isAgentModule(module)) notFound();

  const config = agentSubNavigation[module];
  const requestedSection = query.section;
  const section = config.some((item) => item.id === requestedSection)
    ? requestedSection!
    : agentDefaultSections[module];
  const supportContacts =
    module === "messages" && section === "support-tickets"
      ? await getSupportContactOptionsForRole("AGENT")
      : [];
  if (module === "listings" && section === "add-listing") {
    redirect("/agent/listings/new");
  }
  if (module === "sellers" && section === "assign-seller") {
    const sectionTitle = config.find((item) => item.id === section)?.label ?? "Request Seller Assignment";
    return (
      <AgentShell active={module} agentName={agent.name} currentSubsection={section} title={sectionTitle}>
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">{sectionTitle}</h2>
        </div>
        <AgentSellerAssignmentRequestForm />
      </AgentShell>
    );
  }
  const search = query.q?.trim().slice(0, 100) ?? "";
  const listingCategories = ["HOUSE", "LAND", "CAR", "OTHER"] as const;
  const listingTypes = ["SALE", "RENT"] as const;
  const listingCategoryFilter =
    listingCategories.find((category) => category === query.category) ?? "";
  const listingTypeFilter =
    listingTypes.find((type) => type === query.type) ?? "";
  const listingSearchFilters: AgentSearchFilter[] = [
    {
      name: "category",
      label: "Category",
      value: listingCategoryFilter,
      placeholder: "All categories",
      options: [
        { value: "HOUSE", label: "House" },
        { value: "LAND", label: "Land" },
        { value: "CAR", label: "Car" },
        { value: "OTHER", label: "Other" },
      ],
    },
    {
      name: "type",
      label: "Listing type",
      value: listingTypeFilter,
      placeholder: "All types",
      options: [
        { value: "SALE", label: "For sale" },
        { value: "RENT", label: "For rent" },
      ],
    },
  ];
  const pageNumber = Number(query.page);
  const page =
    Number.isSafeInteger(pageNumber) && pageNumber > 0
      ? Math.min(pageNumber, 1000)
      : 1;
  const prisma = getPrisma();
  const sectionTitle =
    config.find((item) => item.id === section)?.label ?? "Agent workspace";
  let description = "Information and actions related to your assigned work.";
  let columns: string[] = [];
  let rows: AgentDataRow[] = [];
  let total = 0;
  let canSearch = true;
  let stats: { label: string; value: number | string; tone: "blue" | "green" | "yellow" | "violet"; icon: "home" | "check" | "users" | "agent" | "clock" }[] = [];
  let sellerFollowUpTargets: { id: string; label: string }[] = [];
  let listingOverviewCharts: AgentListingChartsData | null = null;
  let sellerOverviewCharts: AgentSellerAnalytics["charts"] | null = null;
  let sellerAnalytics: AgentSellerAnalytics | null = null;
  let customerAnalytics: AgentCustomerAnalytics | null = null;
  let dealAnalytics: AgentDealAnalytics | null = null;
  let balanceAnalytics: AgentBalanceAnalytics | null = null;
  let messageAnalytics: AgentMessageAnalytics | null = null;
  let sellerMessageThreads: AgentMessageConversation[] = [];
  let customerMessageThreads: AgentMessageConversation[] = [];
  let sellerOverviewMessageRows: AgentDataRow[] = [];
  let notificationAnalytics: AgentNotificationAnalytics | null = null;
  let profileAnalytics: AgentProfileAnalytics | null = null;
  let settingsAnalytics: AgentSettingsAnalytics | null = null;
  let customerFollowUpTargets: { id: string; label: string }[] = [];
  let profileFormData: {
    name: string;
    phone: string;
    profilePhotoUrl: string;
  } | null = null;
  let profileRequestData: {
    email: string;
    country: string;
    province: string;
    district: string;
    sector: string;
    cell: string;
    village: string;
    referralSource: string;
    latitude: number | null;
    longitude: number | null;
  } | null = null;
  let profileChangeRequestHistory: {
    id: string;
    publicId: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    reason: string;
    reviewNote: string | null;
    createdAt: string;
    reviewedAt: string | null;
    changes: { label: string; value: string }[];
  }[] = [];
  const notificationPreferences: Partial<Record<
    "assignments" | "inquiries" | "listings" | "deals" | "commissions" | "support",
    boolean
  >> = {};
  let sessionRecords: { id: string; createdAt: Date; expiresAt: Date; isCurrent: boolean }[] = [];
  let dealInquiryOptions: DealInquiryOption[] = [];
  const skip = (page - 1) * pageSize;

  if (module === "sellers") {
    const activeAssignments = await prisma.sellerAgentAssignment.findMany({
      where: { agentId: agent.id, status: "ACTIVE" },
      select: {
        id: true,
        sellerId: true,
        seller: { select: { name: true } },
      },
    });
    const sellerIds = activeAssignments.map(({ sellerId }) => sellerId);
    sellerFollowUpTargets = activeAssignments.map((item) => ({
      id: item.id,
      label: item.seller.name,
    }));
    sellerAnalytics = await getAgentSellerAnalytics(agent.id, sellerIds);
    sellerOverviewCharts = sellerAnalytics.charts;
    if (section === "seller-overview") {
      const countForStatus = (status: string) =>
        sellerAnalytics?.listingStatusCounts.find(
          (item) => item.status === status,
        )?.count ?? 0;
      const countForType = (type: string) =>
        sellerAnalytics?.charts.listingTypeSlices.find(
          (slice) =>
            slice.label === (type === "SALE" ? "For sale" : "For rent"),
        )?.count ?? 0;

      stats = [
        { label: "My Sellers", value: sellerAnalytics.activeSellerCount, tone: "blue", icon: "users" },
        { label: "Seller Listings", value: sellerAnalytics.sellerListingCount, tone: "blue", icon: "home" },
        { label: "For Sale", value: countForType("SALE"), tone: "green", icon: "home" },
        { label: "For Rent", value: countForType("RENT"), tone: "violet", icon: "home" },
        { label: "Sold Listings", value: countForStatus("SOLD"), tone: "green", icon: "check" },
        { label: "Rented Listings", value: countForStatus("RENTED"), tone: "green", icon: "check" },
        { label: "Open Seller Requests", value: sellerAnalytics.openRequestCount, tone: "yellow", icon: "clock" },
        { label: "Seller Conversations", value: sellerAnalytics.conversationCount, tone: "blue", icon: "users" },
        { label: "Pending Follow-ups", value: sellerAnalytics.followUps.pending, tone: "yellow", icon: "clock" },
        { label: "Overdue Follow-ups", value: sellerAnalytics.followUps.overdue, tone: "violet", icon: "clock" },
      ];
      total = sellerAnalytics.activeSellerCount;
      canSearch = false;
      description =
        "A live summary of the sellers assigned to you, their listings, conversations and follow-ups.";
    } else if (section === "seller-follow-ups") {
      const where: Prisma.AgentFollowUpWhereInput = {
        agentId: agent.id,
        sellerAssignmentId: { not: null },
        sellerAssignment: {
          is: { agentId: agent.id },
        },
        ...(search
          ? {
              OR: [
                { note: { contains: search, mode: "insensitive" } },
                { sellerAssignment: { is: { seller: { is: { name: { contains: search, mode: "insensitive" } } } } } },
              ],
            }
          : {}),
      };
      const [items, count] = await Promise.all([
        prisma.agentFollowUp.findMany({
          where,
          orderBy: [
            { completedAt: { sort: "asc", nulls: "first" } },
            { dueAt: "asc" },
          ],
          skip,
          take: pageSize,
          select: {
            id: true,
            note: true,
            dueAt: true,
            completedAt: true,
            sellerAssignment: {
              select: {
                id: true,
                seller: { select: { name: true } },
              },
            },
          },
        }),
        prisma.agentFollowUp.count({ where }),
      ]);
      rows = items.map((item) => ({
        ...makeRow("follow-ups", item.id, item.sellerAssignment?.seller.name ?? "Seller follow-up", [
          item.note,
          safeDate(item.dueAt),
          item.completedAt
            ? "Completed"
            : item.dueAt < new Date()
              ? "Overdue"
              : "Upcoming",
        ]),
      }));
      total = count;
      columns = ["Reminder", "Due date", "Status"];
      description = "Reminders you created for sellers assigned to your Agent account.";
    } else if (section === "seller-listings") {
      const assignedSellerListingsWhere: Prisma.ListingWhereInput = {
        sellerId: { in: sellerIds },
      };
      const where: Prisma.ListingWhereInput = {
        ...assignedSellerListingsWhere,
        ...(search
          ? { OR: [{ title: { contains: search, mode: "insensitive" } }, { location: { contains: search, mode: "insensitive" } }] }
          : {}),
      };
      const [items, count] = await Promise.all([
        prisma.listing.findMany({
          where,
          orderBy: { updatedAt: "desc" },
          skip,
          take: pageSize,
          select: { id: true, title: true, status: true, listingType: true, location: true, updatedAt: true },
        }),
        prisma.listing.count({ where }),
      ]);
      rows = items.map((item) =>
        makeRow("listings", item.id, item.title, [
          item.status.replaceAll("_", " "),
          item.listingType?.replaceAll("_", " ") ?? "Not specified",
          item.location,
          safeDate(item.updatedAt),
        ]),
      );
      total = count;
      columns = ["Status", "Type", "Location", "Updated"];
      description = "Listings belonging only to your currently assigned sellers.";
    } else if (section === "seller-requests") {
      const searchedMessageThreadIds = search
        ? await findMongoSupportMessageThreadIds(search)
        : [];
      const where = {
        sellerId: { $in: sellerIds },
        channel: "SELLER",
        status: { $in: ["OPEN", "IN_PROGRESS"] },
        ...(search
          ? {
              $or: [
                {
                  subject: {
                    $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                    $options: "i",
                  },
                },
                { id: { $in: searchedMessageThreadIds } },
              ],
            }
          : {}),
      };
      const [threadDocuments, count] = await Promise.all([
        findMongoSupportThreads(where, { skip, limit: pageSize }),
        countMongoSupportThreads(where),
      ]);
      const threadSummaries = await getMongoSupportThreadSummaries(
        threadDocuments.map((thread) => thread.id),
      );
      const sellersForThreads = Array.from(
        new Set(
          threadDocuments
            .map((thread) => thread.sellerId)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const sellerRecords = sellersForThreads.length
        ? await prisma.marketplaceUser.findMany({
            where: { id: { in: sellersForThreads } },
            select: { id: true, name: true },
          })
        : [];
      const sellersById = new Map(
        sellerRecords.map((seller) => [seller.id, seller]),
      );
      const items = threadDocuments.map((thread) => ({
        ...thread,
        seller: thread.sellerId
          ? sellersById.get(thread.sellerId) ?? null
          : null,
        messages: threadSummaries.has(thread.id)
          ? [{ body: threadSummaries.get(thread.id)!.latestMessage }]
          : [],
      }));
      rows = items.map((item) =>
        makeRow("messages", item.id, item.subject, [
          item.seller?.name ?? "Seller",
          item.status.replaceAll("_", " "),
          item.messages[0]?.body ?? "No messages yet",
          safeDate(item.updatedAt),
        ]),
      );
      total = count;
      columns = ["Seller", "Status", "Latest message", "Updated"];
      description = "Support conversations connected to your currently assigned sellers.";
    } else {
      const where: Prisma.SellerAgentAssignmentWhereInput = {
        agentId: agent.id,
        ...(section === "seller-history" ? {} : { status: "ACTIVE" }),
        ...(search
          ? {
              seller: {
                is: {
                  OR: [
                    { name: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                    { phone: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            }
          : {}),
      };
      const [items, count, soldGroups, rentedGroups] = await Promise.all([
        prisma.sellerAgentAssignment.findMany({
          where,
          orderBy: { assignedAt: "desc" },
          skip,
          take: pageSize,
          select: {
            id: true,
            sellerId: true,
            status: true,
            assignedAt: true,
            seller: {
              select: {
                name: true,
                email: true,
                phone: true,
                country: true,
                province: true,
                district: true,
                sector: true,
                cell: true,
                village: true,
                _count: { select: { listings: true } },
              },
            },
          },
        }),
        prisma.sellerAgentAssignment.count({ where }),
        prisma.listing.groupBy({
          by: ["sellerId"],
          where: { sellerId: { in: sellerIds }, status: "SOLD" },
          _count: { _all: true },
        }),
        prisma.listing.groupBy({
          by: ["sellerId"],
          where: { sellerId: { in: sellerIds }, status: "RENTED" },
          _count: { _all: true },
        }),
      ]);
      const soldBySeller = new Map(soldGroups.map((item) => [item.sellerId, item._count._all]));
      const rentedBySeller = new Map(rentedGroups.map((item) => [item.sellerId, item._count._all]));
      rows = items.map((item) =>
        makeRow("sellers", item.id, item.seller.name, [
          item.seller.phone,
          item.seller.email,
          [item.seller.village, item.seller.district, item.seller.province, item.seller.country].filter(Boolean).join(", "),
          item.seller._count.listings.toLocaleString(),
          (soldBySeller.get(item.sellerId) ?? 0).toLocaleString(),
          (rentedBySeller.get(item.sellerId) ?? 0).toLocaleString(),
          safeDate(item.assignedAt),
          item.status,
        ]),
      );
      total = count;
      columns = ["Phone", "Email", "Location", "Listings", "Sold", "Rented", "Assigned", "Status"];
      description =
        section === "seller-history"
          ? "Assignment history for sellers assigned to your Agent account."
          : "Seller records assigned to you by ILS administrators. Assignment changes are controlled by ILS.";
    }
    if (section !== "seller-overview") {
      const listingCountForStatus = (status: string) =>
        sellerAnalytics?.listingStatusCounts.find(
          (item) => item.status === status,
        )?.count ?? 0;
      const requestCountForStatus = (status: string) =>
        sellerAnalytics?.requestStatusCounts.find(
          (item) => item.status === status,
        )?.count ?? 0;
      const assignmentCountForStatus = (status: string) =>
        sellerAnalytics?.assignmentCounts.find(
          (item) => item.status === status,
        )?.count ?? 0;
      const assignmentCount = sellerAnalytics.assignmentCounts.reduce(
        (sum, item) => sum + item.count,
        0,
      );
      const forSaleCount =
        sellerAnalytics.charts.listingTypeSlices.find(
          (slice) => slice.label === "For sale",
        )?.count ?? 0;
      const forRentCount =
        sellerAnalytics.charts.listingTypeSlices.find(
          (slice) => slice.label === "For rent",
        )?.count ?? 0;

      if (section === "seller-listings") {
        stats = [
          { label: "Seller Listings", value: sellerAnalytics.sellerListingCount, tone: "blue", icon: "home" },
          { label: "Pending", value: listingCountForStatus("PENDING"), tone: "yellow", icon: "clock" },
          { label: "Approved", value: listingCountForStatus("APPROVED"), tone: "green", icon: "check" },
          { label: "Sold & Rented", value: listingCountForStatus("SOLD") + listingCountForStatus("RENTED"), tone: "violet", icon: "check" },
        ];
      } else if (section === "seller-requests") {
        stats = [
          { label: "Active Requests", value: sellerAnalytics.openRequestCount, tone: "yellow", icon: "clock" },
          { label: "Open", value: requestCountForStatus("OPEN"), tone: "blue", icon: "clock" },
          { label: "In Progress", value: requestCountForStatus("IN_PROGRESS"), tone: "violet", icon: "clock" },
          { label: "Resolved", value: requestCountForStatus("RESOLVED"), tone: "green", icon: "check" },
        ];
      } else if (section === "seller-follow-ups") {
        const upcomingFollowUps = Math.max(
          sellerAnalytics.followUps.pending - sellerAnalytics.followUps.overdue,
          0,
        );
        stats = [
          { label: "Pending", value: sellerAnalytics.followUps.pending, tone: "yellow", icon: "clock" },
          { label: "Overdue", value: sellerAnalytics.followUps.overdue, tone: "violet", icon: "clock" },
          { label: "Upcoming", value: upcomingFollowUps, tone: "blue", icon: "clock" },
          { label: "Completed", value: sellerAnalytics.followUps.completed, tone: "green", icon: "check" },
        ];
      } else if (section === "seller-history") {
        stats = [
          { label: "Assignments", value: assignmentCount, tone: "blue", icon: "users" },
          { label: "Active", value: assignmentCountForStatus("ACTIVE"), tone: "green", icon: "check" },
          { label: "Ended", value: assignmentCountForStatus("ENDED"), tone: "violet", icon: "clock" },
          { label: "Current Sellers", value: sellerAnalytics.activeSellerCount, tone: "yellow", icon: "users" },
        ];
      } else if (section === "seller-details") {
        stats = [
          { label: "Active Sellers", value: sellerAnalytics.activeSellerCount, tone: "blue", icon: "users" },
          { label: "With Location", value: sellerAnalytics.sellerWithLocationCount, tone: "green", icon: "users" },
          { label: "Seller Listings", value: sellerAnalytics.sellerListingCount, tone: "violet", icon: "home" },
          { label: "Assignments", value: assignmentCount, tone: "yellow", icon: "check" },
        ];
      } else {
        stats = [
          { label: "Active Sellers", value: sellerAnalytics.activeSellerCount, tone: "blue", icon: "users" },
          { label: "Seller Listings", value: sellerAnalytics.sellerListingCount, tone: "violet", icon: "home" },
          { label: "For Sale", value: forSaleCount, tone: "green", icon: "home" },
          { label: "For Rent", value: forRentCount, tone: "yellow", icon: "home" },
        ];
      }
    }
  } else if (module === "listings") {
    const activeSellerAssignments = await prisma.sellerAgentAssignment.findMany({
      where: { agentId: agent.id, status: "ACTIVE" },
      select: { sellerId: true },
    });
    const assignedSellerIds = activeSellerAssignments.map((item) => item.sellerId);
    const listingScope: Prisma.ListingWhereInput = {
      OR: [
        { assignedAgentId: agent.id },
        { sellerId: { in: assignedSellerIds } },
      ],
    };
    const statusBySection: Record<string, string> = {
      pending: "PENDING",
      approved: "APPROVED",
      rejected: "REJECTED",
      sold: "SOLD",
      rented: "RENTED",
      suspended: "SUSPENDED",
    };
    const isListingOverview = section === "listing-overview";
    const where: Prisma.ListingWhereInput = {
      ...listingScope,
      ...(!isListingOverview && statusBySection[section]
        ? {
            status: statusBySection[section] as Prisma.EnumListingStatusFilter["equals"],
          }
        : {}),
      ...(!isListingOverview && listingCategoryFilter
        ? { category: listingCategoryFilter }
        : {}),
      ...(!isListingOverview && listingTypeFilter
        ? { listingType: listingTypeFilter }
        : {}),
      ...(!isListingOverview && search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { location: { contains: search, mode: "insensitive" } },
              { seller: { is: { name: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };
    const [items, count, listingAnalytics] = await Promise.all([
      prisma.listing.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          title: true,
          category: true,
          listingType: true,
          price: true,
          status: true,
          location: true,
          createdAt: true,
          seller: { select: { name: true } },
        },
      }),
      prisma.listing.count({ where }),
      getAgentListingAnalytics(agent.id, assignedSellerIds),
    ]);
    const listingCounts = new Map<string, number>(
      listingAnalytics.statusCounts.map(({ status, count: statusCount }) => [
        status,
        statusCount,
      ]),
    );
    const countForStatus = (status: string) => listingCounts.get(status) ?? 0;
    const listingCount = listingAnalytics.listingCount;
    listingOverviewCharts = listingAnalytics.charts;
    rows = items.map((item) =>
      makeRow("listings", item.id, item.title, [
        item.seller?.name ?? "Agent listing",
        item.category?.replaceAll("_", " ") ?? "Uncategorized",
        item.listingType?.replaceAll("_", " ") ?? "Not specified",
        amount(item.price),
        item.status.replaceAll("_", " "),
        item.location,
        safeDate(item.createdAt),
      ]),
    );
    total = count;
    columns = ["Seller", "Category", "Type", "Price", "Status", "Location", "Submitted"];

    if (isListingOverview) {
      const statusLabels = [
        "PENDING",
        "APPROVED",
        "REJECTED",
        "SOLD",
        "RENTED",
        "SUSPENDED",
        "EXPIRED",
      ];
      const statusCards = statusLabels.map((status) => ({
        label: `${status.replaceAll("_", " ")} listings`,
        value: countForStatus(status),
        tone:
          status === "APPROVED" || status === "SOLD" || status === "RENTED"
            ? "green" as const
            : status === "PENDING"
              ? "yellow" as const
              : status === "REJECTED" || status === "SUSPENDED"
                ? "violet" as const
                : "blue" as const,
        icon:
          status === "APPROVED" || status === "SOLD" || status === "RENTED"
            ? "check" as const
            : status === "PENDING"
              ? "clock" as const
              : "home" as const,
      }));
      stats = [
        { label: "All Listings", value: listingCount, tone: "blue", icon: "home" },
        ...statusCards,
        { label: "Agent Listings", value: listingAnalytics.agentListingCount, tone: "violet", icon: "agent" },
        { label: "Seller Listings", value: listingAnalytics.sellerListingCount, tone: "green", icon: "users" },
      ];
      canSearch = false;
      description =
        "A live overview of listings you submitted and listings connected to your active seller assignments.";
    } else {
      const selectedStatus = statusBySection[section];
      const selectedStatusCards = selectedStatus
        ? [
            selectedStatus,
            ...["PENDING", "APPROVED", "REJECTED", "SOLD", "RENTED", "SUSPENDED", "EXPIRED"]
              .filter((status) => status !== selectedStatus)
              .slice(0, 2),
          ]
        : ["PENDING", "APPROVED", "REJECTED"];
      stats = [
        { label: "All Listings", value: listingCount, tone: "blue", icon: "home" },
        ...selectedStatusCards.map((status) => ({
          label: `${status.replaceAll("_", " ")} listings`,
          value: countForStatus(status),
          tone:
            status === "APPROVED" || status === "SOLD" || status === "RENTED"
              ? "green" as const
              : status === "PENDING"
                ? "yellow" as const
                : status === "REJECTED" || status === "SUSPENDED"
                  ? "violet" as const
                  : "blue" as const,
          icon:
            status === "APPROVED" || status === "SOLD" || status === "RENTED"
              ? "check" as const
              : status === "PENDING"
                ? "clock" as const
                : "home" as const,
        })),
      ];
      description =
        "Listings submitted or assigned to you. Only ILS staff can approve or reject listings.";
    }
  } else if (module === "customers") {
    const followUpsOnly = section === "customer-follow-ups";
    customerAnalytics = await getAgentCustomerAnalytics(agent.id);
    const inquiryCountForStatus = (status: string) =>
      customerAnalytics?.statusCounts.find((item) => item.status === status)
        ?.count ?? 0;
    const openInquiryCount = inquiryCountForStatus("OPEN");
    const assignedInquiryCount = inquiryCountForStatus("ASSIGNED");
    const closedInquiryCount = inquiryCountForStatus("CLOSED");
    const activeInquiryCount = openInquiryCount + assignedInquiryCount;
    const forSaleListingCount =
      customerAnalytics.charts.listingTypeSlices.find(
        (slice) => slice.label === "For sale",
      )?.count ?? 0;
    const forRentListingCount =
      customerAnalytics.charts.listingTypeSlices.find(
        (slice) => slice.label === "For rent",
      )?.count ?? 0;
    if (followUpsOnly) {
      const where: Prisma.AgentFollowUpWhereInput = {
        agentId: agent.id,
        customerInquiryId: { not: null },
        ...(search
          ? {
              OR: [
                { note: { contains: search, mode: "insensitive" } },
                { customerInquiry: { is: { message: { contains: search, mode: "insensitive" } } } },
              ],
            }
          : {}),
      };
      const [items, count, targets] = await Promise.all([
        prisma.agentFollowUp.findMany({
          where,
          orderBy: [
            { completedAt: { sort: "asc", nulls: "first" } },
            { dueAt: "asc" },
          ],
          skip,
          take: pageSize,
          select: {
            id: true,
            note: true,
            dueAt: true,
            completedAt: true,
            customerInquiry: {
              select: {
                id: true,
                guestName: true,
                customer: { select: { name: true } },
                listing: { select: { title: true } },
              },
            },
          },
        }),
        prisma.agentFollowUp.count({ where }),
        prisma.customerInquiry.findMany({
          where: {
            assignedAgentId: agent.id,
            status: { in: ["OPEN", "ASSIGNED"] },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            guestName: true,
            customer: { select: { name: true } },
            listing: { select: { title: true } },
          },
        }),
      ]);
      customerFollowUpTargets = targets.map((item) => ({
        id: item.id,
        label: `${item.customer?.name ?? item.guestName ?? "Customer"}${item.listing?.title ? ` · ${item.listing.title}` : ""}`,
      }));
      rows = items.map((item) => ({
        ...makeRow(
          "follow-ups",
          item.id,
          item.customerInquiry?.customer?.name ?? item.customerInquiry?.guestName ?? "Customer follow-up",
          [
            item.customerInquiry?.listing?.title ?? "Listing not specified",
            item.note,
            safeDate(item.dueAt),
            item.completedAt
              ? "Completed"
              : item.dueAt < new Date()
                ? "Overdue"
                : "Upcoming",
          ],
        ),
      }));
      total = count;
      columns = ["Interested listing", "Reminder", "Due date", "Status"];
      const upcomingFollowUpCount = Math.max(
        customerAnalytics.followUps.pending -
          customerAnalytics.followUps.overdue,
        0,
      );
      stats = [
        { label: "Pending", value: customerAnalytics.followUps.pending, tone: "yellow", icon: "clock" },
        { label: "Overdue", value: customerAnalytics.followUps.overdue, tone: "violet", icon: "clock" },
        { label: "Upcoming", value: upcomingFollowUpCount, tone: "blue", icon: "clock" },
        { label: "Completed", value: customerAnalytics.followUps.completed, tone: "green", icon: "check" },
      ];
      description = "Follow-up reminders you scheduled for customer inquiries.";
    } else {
      const where: Prisma.CustomerInquiryWhereInput = {
        assignedAgentId: agent.id,
        ...(section === "new-inquiries" ? { status: "OPEN" } : {}),
        ...(section === "active-customers" ? { status: { in: ["OPEN", "ASSIGNED"] } } : {}),
        ...(section === "interested-listings" ? { listingId: { not: null } } : {}),
        ...(search
          ? {
              OR: [
                { message: { contains: search, mode: "insensitive" } },
                { guestName: { contains: search, mode: "insensitive" } },
                { guestEmail: { contains: search, mode: "insensitive" } },
                { guestPhone: { contains: search, mode: "insensitive" } },
                { customer: { is: { OR: [{ name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }, { phone: { contains: search, mode: "insensitive" } }] } } },
                { listing: { is: { title: { contains: search, mode: "insensitive" } } } },
              ],
            }
          : {}),
      };
      const [items, count] = await Promise.all([
        prisma.customerInquiry.findMany({
          where,
          orderBy: { createdAt: "desc" },
          skip,
          take: pageSize,
          select: {
            id: true,
            guestName: true,
            guestEmail: true,
            guestPhone: true,
            message: true,
            status: true,
            createdAt: true,
            customer: { select: { name: true, email: true, phone: true } },
            listing: { select: { title: true, price: true, listingType: true } },
          },
        }),
        prisma.customerInquiry.count({ where }),
      ]);
      rows = items.map((item) =>
        makeRow("customers", item.id, item.customer?.name ?? item.guestName ?? "Guest customer", [
          item.customer?.phone ?? item.guestPhone,
          item.customer?.email ?? item.guestEmail,
          item.listing?.title,
          item.listing?.listingType?.replaceAll("_", " ") ?? "Not specified",
          item.listing?.price ? amount(item.listing.price) : "Not provided",
          item.status.replaceAll("_", " "),
          safeDate(item.createdAt),
        ]),
      );
      total = count;
      columns = ["Phone", "Email", "Interested listing", "Buy / Rent", "Price", "Status", "Inquiry date"];
      if (section === "customer-overview") {
        stats = [
          { label: "All Inquiries", value: customerAnalytics.inquiryCount, tone: "blue", icon: "users" },
          { label: "Open Inquiries", value: openInquiryCount, tone: "yellow", icon: "clock" },
          { label: "Assigned Inquiries", value: assignedInquiryCount, tone: "violet", icon: "check" },
          { label: "Closed Inquiries", value: closedInquiryCount, tone: "green", icon: "check" },
          { label: "Active Inquiries", value: activeInquiryCount, tone: "blue", icon: "users" },
          { label: "Interested Inquiries", value: customerAnalytics.linkedInquiryCount, tone: "yellow", icon: "home" },
          { label: "Pending Follow-ups", value: customerAnalytics.followUps.pending, tone: "violet", icon: "clock" },
          { label: "Overdue Follow-ups", value: customerAnalytics.followUps.overdue, tone: "yellow", icon: "clock" },
          { label: "For Sale Listings", value: forSaleListingCount, tone: "green", icon: "home" },
          { label: "For Rent Listings", value: forRentListingCount, tone: "violet", icon: "home" },
        ];
        canSearch = false;
      } else if (section === "new-inquiries") {
        stats = [
          { label: "New Inquiries", value: openInquiryCount, tone: "yellow", icon: "clock" },
          { label: "Assigned", value: assignedInquiryCount, tone: "blue", icon: "users" },
          { label: "Interested Listings", value: customerAnalytics.linkedInquiryCount, tone: "violet", icon: "home" },
          { label: "Closed", value: closedInquiryCount, tone: "green", icon: "check" },
        ];
      } else if (section === "active-customers") {
        stats = [
          { label: "Active Inquiries", value: activeInquiryCount, tone: "blue", icon: "users" },
          { label: "New Inquiries", value: openInquiryCount, tone: "yellow", icon: "clock" },
          { label: "Assigned", value: assignedInquiryCount, tone: "violet", icon: "check" },
          { label: "Pending Follow-ups", value: customerAnalytics.followUps.pending, tone: "green", icon: "clock" },
        ];
      } else if (section === "customer-history") {
        stats = [
          { label: "All Inquiries", value: customerAnalytics.inquiryCount, tone: "blue", icon: "users" },
          { label: "Closed", value: closedInquiryCount, tone: "green", icon: "check" },
          { label: "Active", value: activeInquiryCount, tone: "yellow", icon: "clock" },
          { label: "Interested Listings", value: customerAnalytics.linkedInquiryCount, tone: "violet", icon: "home" },
        ];
      } else if (section === "interested-listings") {
        stats = [
          { label: "Interested Inquiries", value: customerAnalytics.linkedInquiryCount, tone: "blue", icon: "home" },
          { label: "For Sale", value: forSaleListingCount, tone: "green", icon: "check" },
          { label: "For Rent", value: forRentListingCount, tone: "violet", icon: "home" },
          { label: "Active Inquiries", value: activeInquiryCount, tone: "yellow", icon: "clock" },
        ];
      } else {
        stats = [
          { label: "All Inquiries", value: customerAnalytics.inquiryCount, tone: "blue", icon: "users" },
          { label: "Active Inquiries", value: activeInquiryCount, tone: "yellow", icon: "clock" },
          { label: "New Inquiries", value: openInquiryCount, tone: "violet", icon: "home" },
          { label: "Closed", value: closedInquiryCount, tone: "green", icon: "check" },
        ];
      }
      description = "Customer inquiries routed to you for listings you manage.";
    }
  } else if (module === "deals") {
    const activeSellerAssignments = await prisma.sellerAgentAssignment.findMany({
      where: { agentId: agent.id, status: "ACTIVE" },
      select: { sellerId: true },
    });
    const dealInquiries = await prisma.customerInquiry.findMany({
      where: {
        assignedAgentId: agent.id,
        status: { in: ["OPEN", "ASSIGNED"] },
        listing: {
          is: {
            status: "APPROVED",
            listingType: { in: ["SALE", "RENT"] },
            OR: [
              { assignedAgentId: agent.id },
              { sellerId: { in: activeSellerAssignments.map((item) => item.sellerId) } },
            ],
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        guestName: true,
        customer: { select: { name: true } },
        listing: { select: { title: true, listingType: true, price: true } },
      },
    });
    dealInquiryOptions = dealInquiries.flatMap((inquiry) => {
      const listing = inquiry.listing;
      if (
        !listing ||
        listing.price === null ||
        (listing.listingType !== "SALE" && listing.listingType !== "RENT")
      ) {
        return [];
      }
      return [{
            id: inquiry.id,
            customerName: inquiry.customer?.name ?? inquiry.guestName ?? "Customer",
            listingTitle: listing.title,
            listingType: listing.listingType,
            suggestedAmount: listing.price.toString(),
          }];
    });
    const where: Prisma.PropertyTransactionWhereInput = {
      agentId: agent.id,
      ...(section === "sales-in-progress"
        ? { transactionType: "SALE", status: "PENDING" }
        : section === "rentals-in-progress"
          ? { transactionType: "RENT", status: "PENDING" }
          : section === "completed-deals"
            ? { status: "COMPLETED" }
            : section === "cancelled-deals"
              ? { status: "CANCELLED" }
              : {}),
      ...(search
        ? {
            OR: [
              {
                listing: {
                  is: {
                    title: { contains: search, mode: "insensitive" },
                  },
                },
              },
              {
                customer: {
                  is: {
                    name: { contains: search, mode: "insensitive" },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const [items, count, dealAnalyticsResult] = await Promise.all([
      prisma.propertyTransaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          transactionType: true,
          amount: true,
          status: true,
          createdAt: true,
          completedAt: true,
          listing: { select: { title: true } },
          customer: { select: { name: true } },
          commission: { select: { amount: true, status: true } },
        },
      }),
      prisma.propertyTransaction.count({ where }),
      getAgentDealAnalytics(agent.id),
    ]);
    dealAnalytics = dealAnalyticsResult;
    rows = items.map((item) =>
      makeRow("deals", item.id, item.listing.title, [
        item.customer?.name ?? "Customer not recorded",
        item.transactionType === "SALE" ? "Sale" : "Rental",
        amount(item.amount),
        item.status.replaceAll("_", " "),
        item.commission ? `${amount(item.commission.amount)} · ${item.commission.status}` : "Not calculated",
        safeDate(item.completedAt ?? item.createdAt),
      ]),
    );
    total = count;
    columns = ["Customer", "Deal type", "Amount", "Status", "Commission status", "Date"];
    const countForStatus = (status: string) =>
      dealAnalyticsResult.statusCounts.find((item) => item.status === status)
        ?.count ?? 0;
    const amountForStatus = (status: string) =>
      dealAnalyticsResult.statusCounts.find((item) => item.status === status)
        ?.amount ?? 0;
    const countForTypeAndStatus = (type: string, status: string) =>
      dealAnalyticsResult.breakdown.find(
        (item) => item.type === type && item.status === status,
      )?.count ?? 0;
    const formatDealAmount = (value: number) =>
      `RWF ${amountFormatter.format(value)}`;
    const commissionAmountForStatus = (status: string) =>
      dealAnalyticsResult.commissionStatusCounts.find(
        (item) => item.status === status,
      )?.amount ?? 0;
    const totalDealAmount = dealAnalyticsResult.statusCounts.reduce(
      (sum, item) => sum + item.amount,
      0,
    );

    if (section === "deal-overview") {
      stats = [
        { label: "All Deals", value: dealAnalyticsResult.totalCount, tone: "blue", icon: "agent" },
        { label: "Pending Sales", value: countForTypeAndStatus("SALE", "PENDING"), tone: "yellow", icon: "clock" },
        { label: "Pending Rentals", value: countForTypeAndStatus("RENT", "PENDING"), tone: "violet", icon: "clock" },
        { label: "Completed Deals", value: countForStatus("COMPLETED"), tone: "green", icon: "check" },
        { label: "Cancelled Deals", value: countForStatus("CANCELLED"), tone: "blue", icon: "home" },
        { label: "Failed Deals", value: countForStatus("FAILED"), tone: "violet", icon: "clock" },
        { label: "Deal Volume", value: formatDealAmount(totalDealAmount), tone: "green", icon: "home" },
        { label: "Completed Volume", value: formatDealAmount(amountForStatus("COMPLETED")), tone: "blue", icon: "check" },
        { label: "Pending Commission", value: formatDealAmount(commissionAmountForStatus("PENDING")), tone: "yellow", icon: "clock" },
        { label: "Paid Commission", value: formatDealAmount(commissionAmountForStatus("PAID")), tone: "violet", icon: "check" },
      ];
      canSearch = false;
    } else if (section === "sales-in-progress" || section === "rentals-in-progress") {
      const type = section === "sales-in-progress" ? "SALE" : "RENT";
      const label = type === "SALE" ? "Sales" : "Rentals";
      stats = [
        { label: `Pending ${label}`, value: countForTypeAndStatus(type, "PENDING"), tone: "yellow", icon: "clock" },
        { label: `Completed ${label}`, value: countForTypeAndStatus(type, "COMPLETED"), tone: "green", icon: "check" },
        { label: `Cancelled ${label}`, value: countForTypeAndStatus(type, "CANCELLED"), tone: "violet", icon: "agent" },
        { label: `Failed ${label}`, value: countForTypeAndStatus(type, "FAILED"), tone: "blue", icon: "clock" },
      ];
    } else if (section === "completed-deals") {
      stats = [
        { label: "Completed Deals", value: countForStatus("COMPLETED"), tone: "green", icon: "check" },
        { label: "Completed Sales", value: countForTypeAndStatus("SALE", "COMPLETED"), tone: "blue", icon: "home" },
        { label: "Completed Rentals", value: countForTypeAndStatus("RENT", "COMPLETED"), tone: "violet", icon: "home" },
        { label: "Completed Amount", value: formatDealAmount(amountForStatus("COMPLETED")), tone: "yellow", icon: "check" },
      ];
    } else if (section === "cancelled-deals") {
      stats = [
        { label: "Cancelled Deals", value: countForStatus("CANCELLED"), tone: "violet", icon: "agent" },
        { label: "Cancelled Sales", value: countForTypeAndStatus("SALE", "CANCELLED"), tone: "blue", icon: "home" },
        { label: "Cancelled Rentals", value: countForTypeAndStatus("RENT", "CANCELLED"), tone: "yellow", icon: "home" },
        { label: "Cancelled Amount", value: formatDealAmount(amountForStatus("CANCELLED")), tone: "green", icon: "check" },
      ];
    } else {
      stats = [
        { label: "All Deals", value: dealAnalyticsResult.totalCount, tone: "blue", icon: "agent" },
        { label: "Pending", value: countForStatus("PENDING"), tone: "yellow", icon: "clock" },
        { label: "Completed", value: countForStatus("COMPLETED"), tone: "green", icon: "check" },
        { label: "Cancelled / Failed", value: countForStatus("CANCELLED") + countForStatus("FAILED"), tone: "violet", icon: "agent" },
      ];
    }
    description = "Transactions connected to your account. Completion and commission approval are controlled by ILS staff.";
  } else if (module === "balance" && section === "balance-overview") {
    balanceAnalytics = await getAgentBalanceAnalytics(agent.id);
    const valuesByStatus = new Map(
      balanceAnalytics.commissionStatusCounts.map((item) => [
        item.status,
        item.amount,
      ]),
    );
    const pending = valuesByStatus.get("PENDING") ?? 0;
    const approved = valuesByStatus.get("APPROVED") ?? 0;
    const paid = valuesByStatus.get("PAID") ?? 0;
    stats = [
      { label: "Total Commission", value: `RWF ${amountFormatter.format(approved + paid)}`, tone: "violet", icon: "agent" },
      { label: "Pending Commission", value: `RWF ${amountFormatter.format(pending)}`, tone: "yellow", icon: "clock" },
      { label: "Available Balance", value: `RWF ${amountFormatter.format(approved)}`, tone: "blue", icon: "agent" },
      { label: "Paid Commission", value: `RWF ${amountFormatter.format(paid)}`, tone: "green", icon: "check" },
    ];
    total = balanceAnalytics.commissionCount;
    canSearch = false;
  } else if (module === "balance" && section === "payment-records") {
    const where: Prisma.PaymentWhereInput = {
      transaction: { is: { agentId: agent.id } },
      ...(search
        ? {
            OR: [
              { reference: { contains: search, mode: "insensitive" } },
              { notes: { contains: search, mode: "insensitive" } },
              { listing: { is: { title: { contains: search, mode: "insensitive" } } } },
              { payer: { is: { name: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };
    const [payments, count, analytics] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          amount: true,
          currency: true,
          purpose: true,
          method: true,
          status: true,
          reference: true,
          paidAt: true,
          createdAt: true,
          listing: { select: { title: true } },
          payer: { select: { name: true } },
        },
      }),
      prisma.payment.count({ where }),
      getAgentBalanceAnalytics(agent.id),
    ]);
    balanceAnalytics = analytics;
    rows = payments.map((payment) =>
      makeRow("balance", payment.id, payment.listing?.title ?? "Payment record", [
        `${payment.currency} ${amountFormatter.format(Number(payment.amount))}`,
        payment.payer?.name ?? "Customer not recorded",
        payment.purpose.replaceAll("_", " "),
        payment.method.replaceAll("_", " "),
        payment.status.replaceAll("_", " "),
        payment.reference,
        safeDate(payment.paidAt ?? payment.createdAt),
      ]),
    );
    total = count;
    columns = ["Amount", "Payer", "Purpose", "Method", "Status", "Reference", "Date"];
    const paymentCounts = new Map(
      analytics.paymentStatusCounts.map((item) => [
        item.status,
        item.count,
      ]),
    );
    const paymentAmounts = new Map(
      analytics.paymentStatusCounts.map((item) => [
        item.status,
        item.amount,
      ]),
    );
    stats = [
      { label: "Payment Records", value: analytics.paymentCount, tone: "blue", icon: "agent" },
      { label: "Completed Payments", value: paymentCounts.get("COMPLETED") ?? 0, tone: "green", icon: "check" },
      { label: "Pending Payments", value: paymentCounts.get("PENDING") ?? 0, tone: "yellow", icon: "clock" },
      { label: "Completed Amount", value: `RWF ${amountFormatter.format(paymentAmounts.get("COMPLETED") ?? 0)}`, tone: "violet", icon: "agent" },
    ];
    description = "Payment records connected only to your transactions. ILS staff control payment status.";
  } else if (module === "balance") {
    const statusBySection: Record<string, string> = {
      "pending-commission": "PENDING",
      "approved-commission": "APPROVED",
      "paid-commission": "PAID",
    };
    const where: Prisma.AgentCommissionWhereInput = {
      agentId: agent.id,
      ...(statusBySection[section] ? { status: statusBySection[section] as Prisma.EnumCommissionStatusFilter["equals"] } : {}),
      ...(search
        ? {
            OR: [
              {
                transaction: {
                  is: {
                    listing: {
                      is: {
                        title: { contains: search, mode: "insensitive" },
                      },
                    },
                  },
                },
              },
              { paymentNote: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [items, count, analytics] = await Promise.all([
      prisma.agentCommission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          amount: true,
          rate: true,
          basis: true,
          status: true,
          paidAt: true,
          paymentNote: true,
          createdAt: true,
          transaction: {
            select: {
              transactionType: true,
              listing: { select: { title: true } },
            },
          },
        },
      }),
      prisma.agentCommission.count({ where }),
      getAgentBalanceAnalytics(agent.id),
    ]);
    balanceAnalytics = analytics;
    rows = items.map((item) =>
      makeRow("balance", item.id, item.transaction.listing.title, [
        amount(item.amount),
        `${Number(item.rate)}%`,
        item.transaction.transactionType === "SALE" ? "Sale" : "Rental",
        item.status,
        item.paymentNote,
        safeDate(item.paidAt ?? item.createdAt),
      ]),
    );
    total = count;
    columns = ["Commission", "Rate", "Deal type", "Status", "Payment reference", "Date"];
    const valuesByStatus = new Map(
      analytics.commissionStatusCounts.map((item) => [
        item.status,
        item.amount,
      ]),
    );
    const countsByStatus = new Map(
      analytics.commissionStatusCounts.map((item) => [
        item.status,
        item.count,
      ]),
    );
    const pending = valuesByStatus.get("PENDING") ?? 0;
    const approved = valuesByStatus.get("APPROVED") ?? 0;
    const paid = valuesByStatus.get("PAID") ?? 0;
    const formatCommission = (value: number) =>
      `RWF ${amountFormatter.format(value)}`;
    if (section === "pending-commission") {
      stats = [
        { label: "Pending Commission", value: formatCommission(pending), tone: "yellow", icon: "clock" },
        { label: "Pending Records", value: countsByStatus.get("PENDING") ?? 0, tone: "blue", icon: "agent" },
        { label: "Available Balance", value: formatCommission(approved), tone: "green", icon: "check" },
        { label: "Paid Commission", value: formatCommission(paid), tone: "violet", icon: "check" },
      ];
    } else if (section === "approved-commission") {
      stats = [
        { label: "Available Balance", value: formatCommission(approved), tone: "green", icon: "check" },
        { label: "Approved Records", value: countsByStatus.get("APPROVED") ?? 0, tone: "blue", icon: "agent" },
        { label: "Pending Commission", value: formatCommission(pending), tone: "yellow", icon: "clock" },
        { label: "Paid Commission", value: formatCommission(paid), tone: "violet", icon: "check" },
      ];
    } else if (section === "paid-commission") {
      stats = [
        { label: "Paid Commission", value: formatCommission(paid), tone: "green", icon: "check" },
        { label: "Paid Records", value: countsByStatus.get("PAID") ?? 0, tone: "blue", icon: "agent" },
        { label: "Available Balance", value: formatCommission(approved), tone: "violet", icon: "check" },
        { label: "Pending Commission", value: formatCommission(pending), tone: "yellow", icon: "clock" },
      ];
    } else {
      stats = [
        { label: "Total Commission", value: formatCommission(approved + paid), tone: "violet", icon: "agent" },
        { label: "Commission Records", value: analytics.commissionCount, tone: "blue", icon: "users" },
        { label: "Pending Commission", value: formatCommission(pending), tone: "yellow", icon: "clock" },
        { label: "Paid Commission", value: formatCommission(paid), tone: "green", icon: "check" },
      ];
    }
    description = "Only commission associated with your own completed transactions is shown. ILS staff control commission approval and payment.";
  } else if (module === "messages") {
    const isMessageOverview = section === "message-overview";
    const isCustomerMessages = section === "customer-messages";
    const assignedListingRows = isCustomerMessages
      ? await prisma.listing.findMany({
          where: { assignedAgentId: agent.id },
          select: { id: true },
        })
      : [];
    const customerAgentScope = {
      $or: [
        { agentId: agent.id },
        { listingId: { $in: assignedListingRows.map((listing) => listing.id) } },
      ],
    };
    const adminMessageThreadIds = section === "super-admin-messages"
      ? await listMongoSupportMessageThreadIds({ authorType: "ADMIN" })
      : [];
    const searchedMessageThreadIds = search
      ? await findMongoSupportMessageThreadIds(search)
      : [];
    canSearch = !isMessageOverview;
    const analyticsScope = {
      ...(section === "seller-messages" ? { channel: "SELLER" } : {}),
      ...(isCustomerMessages ? { channel: "CUSTOMER" } : {}),
      ...(section === "super-admin-messages"
        ? { id: { $in: adminMessageThreadIds } }
        : {}),
      ...(section === "support-tickets" || section === "support-history"
        ? { channel: "AGENT" }
        : {}),
      ...(isCustomerMessages ? customerAgentScope : {}),
    };
    const where = {
      ...(isCustomerMessages ? customerAgentScope : { agentId: agent.id }),
      ...analyticsScope,
      ...(section === "support-tickets"
        ? { status: { $in: ["OPEN", "IN_PROGRESS"] } }
        : {}),
      ...(section === "support-history" ? { status: "RESOLVED" } : {}),
      ...(search
        ? {
            $and: [{
              $or: [
                { subject: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
                { id: { $in: searchedMessageThreadIds } },
              ],
            }],
          }
        : {}),
    };
    const [threadDocuments, count, analytics, activeSellerAssignments, sellerAnalytics, sellerThreadDocuments] = await Promise.all([
      findMongoSupportThreads(where, { skip, limit: pageSize }),
      countMongoSupportThreads(where),
      getAgentMessageAnalytics(
        agent.id,
        isCustomerMessages
          ? "CUSTOMER"
          : section === "seller-messages"
            ? "SELLER"
            : "AGENT",
      ),
      section === "seller-messages"
        ? prisma.sellerAgentAssignment.findMany({
            where: { agentId: agent.id, status: "ACTIVE" },
            select: { sellerId: true },
          })
        : Promise.resolve([]),
      section === "message-overview"
        ? getAgentMessageAnalytics(agent.id, "SELLER")
        : Promise.resolve(null),
      section === "message-overview"
        ? findMongoSupportThreads(
            { agentId: agent.id, channel: "SELLER" },
            { limit: 10 },
          )
        : Promise.resolve([]),
    ]);
    const [threadSummaries, sellerThreadSummaries] = await Promise.all([
      getMongoSupportThreadSummaries(
        threadDocuments.map((thread) => thread.id),
      ),
      getMongoSupportThreadSummaries(
        sellerThreadDocuments.map((thread) => thread.id),
      ),
    ]);
    const referencedUserIds = Array.from(
      new Set(
        threadDocuments
          .flatMap((thread) => [thread.sellerId, thread.customerId])
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const referencedUsers = referencedUserIds.length
      ? await prisma.marketplaceUser.findMany({
          where: { id: { in: referencedUserIds } },
          select: { id: true, name: true },
        })
      : [];
    const referencedUsersById = new Map(
      referencedUsers.map((user) => [user.id, user]),
    );
    const items = threadDocuments.map((thread) => {
      const summary = threadSummaries.get(thread.id);
      return {
        ...thread,
        seller: thread.sellerId
          ? { id: thread.sellerId, name: referencedUsersById.get(thread.sellerId)?.name ?? "Seller" }
          : null,
        customer: thread.customerId
          ? { name: referencedUsersById.get(thread.customerId)?.name ?? "Customer" }
          : null,
        messages: summary ? [{ body: summary.latestMessage }] : [],
        _count: { messages: summary?.messageCount ?? 0 },
      };
    });
    const sellerThreads = sellerThreadDocuments.map((thread) => ({
      ...thread,
      messages: sellerThreadSummaries.has(thread.id)
        ? [{ body: sellerThreadSummaries.get(thread.id)!.latestMessage }]
        : [],
    }));
    messageAnalytics = analytics;
    if (section === "seller-messages") {
      const activeSellerIds = new Set(activeSellerAssignments.map((item) => item.sellerId));
      sellerMessageThreads = items.map((item) => ({
        id: item.id,
        subject: item.subject,
        status: item.status,
        updatedAt: item.updatedAt.toISOString(),
        peerName: item.seller?.name ?? "Seller",
        preview: item.messages[0]?.body ?? "",
        messageCount: item._count.messages,
        agentConnected: activeSellerIds.has(item.seller?.id ?? ""),
      }));
      stats = [];
    }
    if (isCustomerMessages) {
      customerMessageThreads = items.map((item) => ({
        id: item.id,
        subject: item.subject,
        status: item.status,
        updatedAt: item.updatedAt.toISOString(),
        peerName: item.customer?.name ?? item.guestName ?? "Customer",
        preview: item.messages[0]?.body ?? "",
        messageCount: item._count.messages,
        agentConnected: true,
      }));
      stats = [];
    }
    rows = items.map((item) => ({
      ...makeRow("messages", item.id, item.subject, [
        item.channel,
        item.status.replaceAll("_", " "),
        item.messages[0]?.body ?? "No messages yet",
        safeDate(item.updatedAt),
      ]),
      href: `/agent/messages/${encodeURIComponent(item.id)}?section=${encodeURIComponent(section)}`,
    }));
    total = count;
    columns = ["Conversation type", "Status", "Latest message", "Updated"];
    const statusCounts = new Map(
      analytics.statusCounts.map((item) => [item.status, item.count]),
    );
    const openCount = statusCounts.get("OPEN") ?? 0;
    const inProgressCount = statusCounts.get("IN_PROGRESS") ?? 0;
    const resolvedCount = statusCounts.get("RESOLVED") ?? 0;
    stats = [
      {
        label:
          section === "support-history"
            ? "Resolved Tickets"
            : section === "support-tickets"
              ? "My Support Tickets"
              : "Conversations",
        value:
          section === "support-history"
            ? resolvedCount
            : analytics.totalThreadCount,
        tone: "blue",
        icon: "users",
      },
      { label: "Open", value: openCount, tone: "yellow", icon: "clock" },
      {
        label: "In Progress",
        value: inProgressCount,
        tone: "violet",
        icon: "agent",
      },
      {
        label: "Resolved",
        value: resolvedCount,
        tone: "green",
        icon: "check",
      },
    ];
    if (section === "message-overview" && sellerAnalytics) {
      const sellerStatusCounts = new Map(
        sellerAnalytics.statusCounts.map((item) => [item.status, item.count]),
      );
      stats.push(
        { label: "Seller Conversations", value: sellerAnalytics.totalThreadCount, tone: "violet", icon: "users" },
        { label: "Seller Open", value: sellerStatusCounts.get("OPEN") ?? 0, tone: "yellow", icon: "clock" },
        { label: "Seller In Progress", value: sellerStatusCounts.get("IN_PROGRESS") ?? 0, tone: "blue", icon: "agent" },
        { label: "Seller Resolved", value: sellerStatusCounts.get("RESOLVED") ?? 0, tone: "green", icon: "check" },
      );
      sellerOverviewMessageRows = sellerThreads.map((item) => ({
        ...makeRow("messages", item.id, item.subject, [
          item.status.replaceAll("_", " "),
          item.messages[0]?.body ?? "No messages yet",
          safeDate(item.updatedAt),
        ]),
      }));
    }
  } else if (module === "notifications") {
    canSearch = false;
    const activeSellerAssignments = await prisma.sellerAgentAssignment.findMany({
      where: { agentId: agent.id, status: "ACTIVE" },
      select: { sellerId: true },
    });
    const listingScope: Prisma.ListingWhereInput = {
      OR: [
        { assignedAgentId: agent.id },
        { sellerId: { in: activeSellerAssignments.map((item) => item.sellerId) } },
      ],
    };
    const [assignments, inquiries, listings, deals, commissions, threads, notificationSettings] = await Promise.all([
      prisma.sellerAgentAssignment.findMany({
        where: { agentId: agent.id, status: "ACTIVE" },
        orderBy: { assignedAt: "desc" },
        take: 25,
        select: { id: true, assignedAt: true, seller: { select: { name: true } } },
      }),
      prisma.customerInquiry.findMany({
        where: { assignedAgentId: agent.id },
        orderBy: { createdAt: "desc" },
        take: 25,
        select: { id: true, createdAt: true, guestName: true, customer: { select: { name: true } }, listing: { select: { title: true } } },
      }),
      prisma.listing.findMany({
        where: { ...listingScope, status: { in: ["APPROVED", "REJECTED", "SUSPENDED"] } },
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: { id: true, title: true, status: true, updatedAt: true },
      }),
      prisma.propertyTransaction.findMany({
        where: { agentId: agent.id },
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: { id: true, status: true, updatedAt: true, listing: { select: { title: true } } },
      }),
      prisma.agentCommission.findMany({
        where: { agentId: agent.id, status: { in: ["APPROVED", "PAID"] } },
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: { id: true, status: true, updatedAt: true, amount: true },
      }),
      listMongoSupportMessageThreadIds({ authorType: "ADMIN" }).then(
        (threadIds) =>
          findMongoSupportThreads(
            { agentId: agent.id, id: { $in: threadIds } },
            { limit: 25 },
          ),
      ),
      prisma.agent.findUnique({
        where: { id: agent.id },
        select: { notificationPreferences: true },
      }),
    ]);
    const preferenceValue = notificationSettings?.notificationPreferences;
    const preferences =
      preferenceValue && typeof preferenceValue === "object" && !Array.isArray(preferenceValue)
        ? preferenceValue
        : null;
    const preferenceKeyByKind: Record<
      AgentNotificationKind,
      "assignments" | "inquiries" | "listings" | "deals" | "commissions" | "support"
    > = {
      "new-assignment": "assignments",
      "new-inquiry": "inquiries",
      "listing-approval": "listings",
      "listing-rejection": "listings",
      "listing-updates": "listings",
      "deal-updates": "deals",
      "commission-updates": "commissions",
      "support-replies": "support",
    } as const;
    const allNotifications: AgentNotification[] = [
      ...assignments.map((item) => ({
        id: `seller-${item.id}`,
        kind: "new-assignment" as const,
        title: "New seller assignment",
        detail: item.seller.name,
        date: item.assignedAt,
        href: `/agent/sellers/${encodeURIComponent(item.id)}`,
      })),
      ...inquiries.map((item) => ({
        id: `inquiry-${item.id}`,
        kind: "new-inquiry" as const,
        title: "Customer inquiry",
        detail: `${item.customer?.name ?? item.guestName ?? "Customer"}${item.listing?.title ? ` · ${item.listing.title}` : ""}`,
        date: item.createdAt,
        href: `/agent/customers/${encodeURIComponent(item.id)}`,
      })),
      ...listings.map((item) => ({
        id: `listing-${item.id}`,
        kind:
          item.status === "APPROVED"
            ? "listing-approval" as const
            : item.status === "REJECTED"
              ? "listing-rejection" as const
              : "listing-updates" as const,
        title: `Listing ${item.status.toLowerCase()}`,
        detail: item.title,
        date: item.updatedAt,
        href: `/agent/listings/${encodeURIComponent(item.id)}`,
      })),
      ...deals.map((item) => ({
        id: `deal-${item.id}`,
        kind: "deal-updates" as const,
        title: `Deal ${item.status.toLowerCase()}`,
        detail: item.listing.title,
        date: item.updatedAt,
        href: `/agent/deals/${encodeURIComponent(item.id)}`,
      })),
      ...commissions.map((item) => ({
        id: `commission-${item.id}`,
        kind: "commission-updates" as const,
        title: `Commission ${item.status.toLowerCase()}`,
        detail: amount(item.amount),
        date: item.updatedAt,
        href: `/agent/balance/${encodeURIComponent(item.id)}`,
      })),
      ...threads.map((item) => ({
        id: `support-${item.id}`,
        kind: "support-replies" as const,
        title: "Support reply received",
        detail: item.subject,
        date: item.updatedAt,
        href: `/agent/messages/${encodeURIComponent(item.id)}`,
      })),
    ].filter((item) => {
      const preferenceKey = preferenceKeyByKind[item.kind];
      return !preferences || preferences[preferenceKey] !== false;
    }).sort((left, right) => right.date.getTime() - left.date.getTime());
    const analytics = getAgentNotificationAnalytics(allNotifications);
    notificationAnalytics = analytics;
    const selectedNotifications = allNotifications.filter(
      (item) =>
        section === "notification-overview" ||
        section === "all-notifications" ||
        item.kind === section,
    );
    const notificationCountFor = (kind: AgentNotificationKind) =>
      analytics.categoryCounts.find((item) => item.kind === kind)?.count ?? 0;
    stats =
      section === "notification-overview" || section === "all-notifications"
        ? [
            { label: "Recent Notifications", value: analytics.totalCount, tone: "blue", icon: "agent" },
            { label: "Seller Assignments", value: notificationCountFor("new-assignment"), tone: "green", icon: "users" },
            { label: "Customer Inquiries", value: notificationCountFor("new-inquiry"), tone: "yellow", icon: "clock" },
            { label: "Support Replies", value: notificationCountFor("support-replies"), tone: "violet", icon: "check" },
          ]
        : [
            { label: sectionTitle, value: selectedNotifications.length, tone: "blue", icon: "agent" },
            { label: "Recent Notifications", value: analytics.totalCount, tone: "green", icon: "users" },
            { label: "Seller Assignments", value: notificationCountFor("new-assignment"), tone: "yellow", icon: "clock" },
            { label: "Customer Inquiries", value: notificationCountFor("new-inquiry"), tone: "violet", icon: "check" },
          ];
    total = selectedNotifications.length;
    const notifications = selectedNotifications.slice(skip, skip + pageSize);
    rows = notifications.map((item) => ({
      id: item.id,
      href: item.href,
      name: item.title,
      values: [item.detail, safeDate(item.date)],
    }));
    columns = ["Details", "Date"];
    description = "Recent account updates derived from your assignments, inquiries, listings, deals, commissions, and support conversations.";
  } else if (module === "profile") {
    canSearch = false;
    const [profile, kyc, changeRequests] = await Promise.all([
      prisma.agent.findUnique({
        where: { id: agent.id },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          country: true,
          province: true,
          district: true,
          sector: true,
          cell: true,
          village: true,
          referralSource: true,
          profilePhotoUrl: true,
          latitude: true,
          longitude: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.kycRecord.findUnique({
        where: { agentId: agent.id },
        select: {
          id: true,
          publicId: true,
          status: true,
          legalName: true,
          documentType: true,
          country: true,
          reviewerNotes: true,
          submittedAt: true,
          documents: {
            orderBy: { createdAt: "desc" },
            select: { id: true, fileName: true, size: true },
          },
        },
      }),
      prisma.agentProfileChangeRequest.findMany({
        where: { agentId: agent.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          publicId: true,
          status: true,
          reason: true,
          reviewNote: true,
          createdAt: true,
          reviewedAt: true,
          requestedChanges: true,
        },
      }),
    ]);
    if (profile) {
      profileFormData = {
        name: profile.name,
        phone: profile.phone ?? "",
        profilePhotoUrl: profile.profilePhotoUrl ?? "",
      };
      profileRequestData = {
        email: profile.email ?? "",
        country: profile.country ?? "",
        province: profile.province ?? "",
        district: profile.district ?? "",
        sector: profile.sector ?? "",
        cell: profile.cell ?? "",
        village: profile.village ?? "",
        referralSource: profile.referralSource ?? "",
        latitude: profile.latitude,
        longitude: profile.longitude,
      };
      profileAnalytics = getAgentProfileAnalytics(
        {
          name: profile.name,
          email: profile.email,
          phone: profile.phone,
          country: profile.country,
          province: profile.province,
          district: profile.district,
          sector: profile.sector,
          cell: profile.cell,
          village: profile.village,
          profilePhotoUrl: profile.profilePhotoUrl,
          kycStatus: kyc?.status ?? null,
        },
        profile.status,
      );
      stats = [
        {
          label: "Profile Fields",
          value: `${profileAnalytics.completedFieldCount} / ${profileAnalytics.totalFieldCount}`,
          tone: "blue",
          icon: "agent",
        },
        {
          label: "Complete Sections",
          value: `${profileAnalytics.completedSectionCount} / ${profileAnalytics.totalSectionCount}`,
          tone: "green",
          icon: "check",
        },
        {
          label: "Account Status",
          value: profileAnalytics.accountStatus.replaceAll("_", " "),
          tone: "violet",
          icon: "users",
        },
        {
          label: "KYC Status",
          value: profileAnalytics.kycStatus.replaceAll("_", " "),
          tone: "yellow",
          icon: "clock",
        },
      ];
    }
    profileChangeRequestHistory = changeRequests.map((item) => ({
      id: item.id,
      publicId: item.publicId,
      status: item.status,
      reason: item.reason,
      reviewNote: item.reviewNote,
      createdAt: item.createdAt.toISOString(),
      reviewedAt: item.reviewedAt?.toISOString() ?? null,
      changes: requestChangeSummaries(item.requestedChanges),
    }));
    rows = [];
    columns = [];
    total = 0;
    description = "Profile details and verification status.";
    if (section === "kyc-information") {
      rows = kyc
        ? [
            makeRow("profile", kyc.id, kyc.legalName ?? agent.name, [
              kyc.status,
              kyc.documentType,
              kyc.country,
              safeDate(kyc.submittedAt),
              `${kyc.documents.length} document(s)`,
              kyc.reviewerNotes,
            ]),
          ]
        : [];
      total = rows.length;
      columns = ["KYC status", "Document type", "Country", "Submitted", "Documents", "Review notes"];
    } else if (section === "personal-information") {
      rows = profile
        ? [makeRow("profile", profile.id, profile.name, [profile.email, profile.phone])]
        : [];
      total = rows.length;
      columns = ["Email", "Phone"];
    } else if (section === "profile-photo") {
      rows = profile
        ? [makeRow("profile", profile.id, profile.name, [profile.profilePhotoUrl ? "Uploaded" : "Not set"])]
        : [];
      total = rows.length;
      columns = ["Profile photo"];
    } else if (section === "location") {
      rows = profile
        ? [
            makeRow("profile", profile.id, profile.name, [
              profile.village,
              profile.cell,
              profile.sector,
              profile.district,
              profile.province,
              profile.country,
            ]),
          ]
        : [];
      total = rows.length;
      columns = ["Village", "Cell", "Sector", "District", "Province", "Country"];
    } else if (section === "registration-details") {
      rows = profile
        ? [
            makeRow("profile", profile.id, profile.name, [
              profile.referralSource,
              safeDate(profile.createdAt),
            ]),
          ]
        : [];
      total = rows.length;
      columns = ["Registration source", "Registered"];
    } else if (section === "account-status") {
      rows = profile
        ? [
            makeRow("profile", profile.id, profile.name, [
              profile.status,
              kyc?.status ?? "Not submitted",
            ]),
          ]
        : [];
      total = rows.length;
      columns = ["Account status", "KYC status"];
    }
  } else if (module === "settings") {
    canSearch = false;
    const token = (await cookies()).get(AGENT_SESSION_COOKIE)?.value;
    const currentTokenHash =
      token && /^[\da-f]{64}$/i.test(token) ? hashSessionToken(token) : "";
    const [sessions, profile, changeRequests] = await Promise.all([
      prisma.agentSession.findMany({
        where: { agentId: agent.id, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        select: { id: true, tokenHash: true, createdAt: true, expiresAt: true },
      }),
      prisma.agent.findUnique({
        where: { id: agent.id },
        select: {
          name: true,
          email: true,
          phone: true,
          notificationPreferences: true,
          country: true,
          province: true,
          district: true,
          sector: true,
          cell: true,
          village: true,
          referralSource: true,
          profilePhotoUrl: true,
          latitude: true,
          longitude: true,
          mfaEnrolledAt: true,
        },
      }),
      prisma.agentProfileChangeRequest.findMany({
        where: { agentId: agent.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          publicId: true,
          status: true,
          reason: true,
          reviewNote: true,
          createdAt: true,
          reviewedAt: true,
          requestedChanges: true,
        },
      }),
    ]);
    sessionRecords = sessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      isCurrent: Boolean(currentTokenHash && session.tokenHash === currentTokenHash),
    }));
    if (profile) {
      profileFormData = {
        name: profile.name,
        phone: profile.phone ?? "",
        profilePhotoUrl: profile.profilePhotoUrl ?? "",
      };
      profileRequestData = {
        email: profile.email ?? "",
        country: profile.country ?? "",
        province: profile.province ?? "",
        district: profile.district ?? "",
        sector: profile.sector ?? "",
        cell: profile.cell ?? "",
        village: profile.village ?? "",
        referralSource: profile.referralSource ?? "",
        latitude: profile.latitude,
        longitude: profile.longitude,
      };
    }
    profileChangeRequestHistory = changeRequests.map((item) => ({
      id: item.id,
      publicId: item.publicId,
      status: item.status,
      reason: item.reason,
      reviewNote: item.reviewNote,
      createdAt: item.createdAt.toISOString(),
      reviewedAt: item.reviewedAt?.toISOString() ?? null,
      changes: requestChangeSummaries(item.requestedChanges),
    }));
    if (profile?.notificationPreferences && typeof profile.notificationPreferences === "object" && !Array.isArray(profile.notificationPreferences)) {
      for (const key of ["assignments", "inquiries", "listings", "deals", "commissions", "support"] as const) {
        const value = profile.notificationPreferences[key];
        if (typeof value === "boolean") notificationPreferences[key] = value;
      }
    }
    settingsAnalytics = getAgentSettingsAnalytics({
      sessions: sessionRecords,
      twoFactorEnabled: Boolean(profile?.mfaEnrolledAt),
      notificationPreferences,
      locationFields: profile
        ? [
            profile.country,
            profile.province,
            profile.district,
            profile.sector,
            profile.cell,
            profile.village,
          ]
        : [],
    });
    stats = [
      {
        label: "Active Sessions",
        value: settingsAnalytics.activeSessionCount,
        tone: "blue",
        icon: "users",
      },
      {
        label: "Two-Factor",
        value: settingsAnalytics.twoFactorEnabled ? "Enabled" : "Disabled",
        tone: settingsAnalytics.twoFactorEnabled ? "green" : "yellow",
        icon: "check",
      },
      {
        label: "Notifications",
        value: `${settingsAnalytics.enabledPreferenceCount} / ${settingsAnalytics.totalPreferenceCount}`,
        tone: "violet",
        icon: "agent",
      },
      {
        label: "Location Fields",
        value: `${settingsAnalytics.completedLocationFieldCount} / ${settingsAnalytics.totalLocationFieldCount}`,
        tone: "blue",
        icon: "home",
      },
    ];
    if (section === "sessions") {
      rows = sessions.map((session) =>
        makeRow("settings", session.id, "Active login session", [
          safeDate(session.createdAt),
          safeDate(session.expiresAt),
        ]),
      );
      total = rows.length;
      columns = ["Signed in", "Expires"];
      description = "Active sessions connected to your Agent account.";
    } else if (section === "two-factor") {
      rows = [
        makeRow("settings", agent.id, "Two-factor authentication", [
          settingsAnalytics.twoFactorEnabled ? "Enabled" : "Disabled",
        ]),
      ];
      total = rows.length;
      columns = ["Status"];
      description = "Manage authenticator-based sign-in verification.";
    } else if (section === "notifications") {
      rows = [
        makeRow("settings", agent.id, "Notification preferences", [
          `${settingsAnalytics.enabledPreferenceCount} of ${settingsAnalytics.totalPreferenceCount} enabled`,
        ]),
      ];
      total = rows.length;
      columns = ["Enabled preferences"];
      description = "Choose which account updates you receive.";
    } else if (section === "location") {
      rows = profile
        ? [
            makeRow("settings", agent.id, "Account location", [
              profile.village,
              profile.cell,
              profile.sector,
              profile.district,
              profile.province,
              profile.country,
            ]),
          ]
        : [];
      total = rows.length;
      columns = ["Village", "Cell", "Sector", "District", "Province", "Country"];
      description = "Update your account location.";
    } else if (section === "password-security") {
      rows = [];
      total = 0;
      columns = [];
      description = "Change the password for your Agent account.";
    } else {
      rows = profile
        ? [
            makeRow("settings", agent.id, "Personal account settings", [
              profile.email,
              profile.phone,
              profile.notificationPreferences ? "Preferences configured" : "Default notifications",
              [profile.district, profile.province, profile.country].filter(Boolean).join(", "),
            ]),
          ]
        : [];
      total = rows.length;
      columns = ["Email", "Phone", "Notifications", "Location"];
      description = "Manage your Agent account details.";
    }
  }

  const isProfileOrSettings = module === "profile" || module === "settings";
  const isSellerOverview =
    module === "sellers" && section === "seller-overview";
  const isListingOverview =
    module === "listings" && section === "listing-overview";
  const isDealOverview =
    module === "deals" && section === "deal-overview";
  const isCustomerOverview =
    module === "customers" && section === "customer-overview";
  const isBalanceOverview =
    module === "balance" && section === "balance-overview";
  const isMessageOverview =
    module === "messages" && section === "message-overview";
  const isNotificationOverview =
    module === "notifications" && section === "notification-overview";
  const isProfileOverview =
    module === "profile" && section === "profile-overview";
  const isSettingsOverview =
    module === "settings" && section === "settings-overview";
  const paginationTotal = total;
  const hasNext = skip + rows.length < paginationTotal;

  return (
    <AgentShell
      active={module}
      agentName={agent.name}
      currentSubsection={section}
      title={sectionTitle}
    >
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">{sectionTitle}</h2>
        {module !== "listings" &&
        module !== "sellers" &&
        module !== "customers" &&
        module !== "deals" &&
        module !== "balance" &&
        module !== "messages" &&
        module !== "notifications" &&
        module !== "profile" &&
        module !== "settings" ? (
          <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>
        ) : null}
      </div>
      {stats.length ? (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <AdminStatCard
              icon={stat.icon}
              key={stat.label}
              label={stat.label}
              tone={stat.tone}
              value={stat.value}
            />
          ))}
        </div>
      ) : null}
      {module === "customers" && customerAnalytics ? (
        <CustomerManagementCharts charts={customerAnalytics.charts} />
      ) : null}
      {isCustomerOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Customer workflows
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agentSubNavigation.customers
              .filter((item) => item.id !== "customer-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {module === "deals" && dealAnalytics ? (
        <AgentDealCharts analytics={dealAnalytics} />
      ) : null}
      {module === "balance" && balanceAnalytics ? (
        <AgentBalanceCharts analytics={balanceAnalytics} />
      ) : null}
      {module === "messages" &&
      section !== "seller-messages" &&
      section !== "customer-messages" &&
      messageAnalytics ? (
        <AgentMessageCharts analytics={messageAnalytics} />
      ) : null}
      {module === "notifications" && notificationAnalytics ? (
        <AgentNotificationCharts analytics={notificationAnalytics} />
      ) : null}
      {module === "profile" && profileAnalytics ? (
        <AgentProfileCharts analytics={profileAnalytics} />
      ) : null}
      {module === "settings" && settingsAnalytics ? (
        <AgentSettingsCharts analytics={settingsAnalytics} />
      ) : null}
      {isSettingsOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Settings sections
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agentSubNavigation.settings
              .filter((item) => item.id !== "settings-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {isProfileOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Profile sections
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agentSubNavigation.profile
              .filter((item) => item.id !== "profile-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {isNotificationOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Notification workflows
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agentSubNavigation.notifications
              .filter((item) => item.id !== "notification-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {isMessageOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Message workflows
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agentSubNavigation.messages
              .filter((item) => item.id !== "message-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {isMessageOverview ? (
        <section className="mb-6">
          <h3 className="mb-3 text-base font-bold text-slate-900">Recent Seller conversations</h3>
          {sellerOverviewMessageRows.length ? (
            <AgentDataTable
              columns={["Status", "Latest message", "Updated"]}
              rows={sellerOverviewMessageRows}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-sm text-slate-500">
              No Seller conversations yet.
            </p>
          )}
        </section>
      ) : null}
      {isBalanceOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Balance workflows
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agentSubNavigation.balance
              .filter((item) => item.id !== "balance-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {isDealOverview ? (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Deal workflows
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {agentSubNavigation.deals
              .filter((item) => item.id !== "deal-overview")
              .map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 text-sm font-semibold text-slate-800 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.id}
                >
                  {item.label}
                </Link>
              ))}
          </div>
        </section>
      ) : null}
      {module === "sellers" &&
      section !== "seller-overview" &&
      sellerOverviewCharts ? (
        <SellerManagementCharts
          charts={sellerOverviewCharts}
          section={section}
        />
      ) : null}
      {isSellerOverview && sellerOverviewCharts ? (
        <>
          <section
            aria-label="Seller management overview charts"
            className="mt-6 grid gap-5 lg:grid-cols-2"
          >
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">
                Listing status
              </h3>
              <div className="mt-5">
                {sellerOverviewCharts.listingStatusSlices.length ? (
                  <AdminDonutChart
                    centerLabel="listings"
                    slices={sellerOverviewCharts.listingStatusSlices}
                  />
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    No seller listings are available yet.
                  </p>
                )}
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">
                Listings by type
              </h3>
              <div className="mt-5">
                {sellerOverviewCharts.listingTypeSlices.some(
                  (slice) => slice.count > 0,
                ) ? (
                  <AdminDonutChart
                    centerLabel="listings"
                    slices={sellerOverviewCharts.listingTypeSlices}
                  />
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    Listing type data will appear when sellers add listings.
                  </p>
                )}
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">
                New seller listings by month
              </h3>
              <div className="mt-5">
                <AdminBarChart
                  items={sellerOverviewCharts.monthlyListingItems}
                />
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">
                Assigned sellers by province
              </h3>
              <div className="mt-5">
                {sellerOverviewCharts.sellerProvinceItems.length ? (
                  <AdminBarChart
                    items={sellerOverviewCharts.sellerProvinceItems}
                  />
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    Seller location details are not available.
                  </p>
                )}
              </div>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
              <h3 className="text-base font-bold text-slate-900">
                Seller follow-up status
              </h3>
              <div className="mt-5">
                {sellerOverviewCharts.followUpSlices.some(
                  (slice) => slice.count > 0,
                ) ? (
                  <AdminDonutChart
                    centerLabel="follow-ups"
                    slices={sellerOverviewCharts.followUpSlices}
                  />
                ) : (
                  <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    No seller follow-ups have been scheduled.
                  </p>
                )}
              </div>
            </article>
          </section>

          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Seller management
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[
                {
                  label: "My Sellers",
                  href: "/agent/sellers?section=my-sellers",
                },
                {
                  label: "Seller Listings",
                  href: "/agent/sellers?section=seller-listings",
                },
                {
                  label: "Seller Requests",
                  href: "/agent/sellers?section=seller-requests",
                },
                {
                  label: "Seller Follow-ups",
                  href: "/agent/sellers?section=seller-follow-ups",
                },
                {
                  label: "Seller History",
                  href: "/agent/sellers?section=seller-history",
                },
              ].map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.label}
                >
                  <span className="block text-sm font-semibold text-slate-800">
                    {item.label}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}
      {module === "listings" && listingOverviewCharts ? (
        <AgentListingCharts charts={listingOverviewCharts} />
      ) : null}
      {isListingOverview ? (
        <>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Listing workflows
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: "My Listings",
                  href: "/agent/listings?section=my-listings",
                },
                {
                  label: "Add Listing",
                  href: "/agent/listings/new",
                },
                {
                  label: "Pending Approval",
                  href: "/agent/listings?section=pending",
                },
                {
                  label: "Approved Listings",
                  href: "/agent/listings?section=approved",
                },
                {
                  label: "Rejected Listings",
                  href: "/agent/listings?section=rejected",
                },
                {
                  label: "Sold Listings",
                  href: "/agent/listings?section=sold",
                },
                {
                  label: "Rented Listings",
                  href: "/agent/listings?section=rented",
                },
                {
                  label: "Suspended Listings",
                  href: "/agent/listings?section=suspended",
                },
              ].map((item) => (
                <Link
                  className="rounded-xl border border-slate-200 p-4 transition hover:border-[#1768ac] hover:bg-blue-50/50"
                  href={item.href}
                  key={item.label}
                >
                  <span className="block text-sm font-semibold text-slate-800">
                    {item.label}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}
      {!isProfileOrSettings && canSearch ? (
        <AgentSearchForm
          filters={module === "listings" ? listingSearchFilters : undefined}
          query={search}
          section={section}
        />
      ) : null}
      {module === "listings" ? (
        <div className="mb-4 flex justify-end">
          <Link
            className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
            href="/agent/listings/new"
          >
            Add Listing
          </Link>
        </div>
      ) : null}
      {module === "deals" &&
      (section === "sales-in-progress" || section === "rentals-in-progress") ? (
        <section className="mb-5">
          <DealSubmissionForm
            inquiries={dealInquiryOptions}
            transactionType={section === "sales-in-progress" ? "SALE" : "RENT"}
          />
        </section>
      ) : null}
      {module === "profile" && section === "kyc-information" ? (
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="text-base font-bold text-slate-900">Identity documents</h3>
          <KycUploadForm
            includeDocumentNumber
            isLocked={rows.some((row) => row.values[0] === "VERIFIED" || row.values[0] === "BLOCKED")}
          />
        </section>
      ) : null}
      {module === "sellers" && section === "seller-follow-ups" ? (
        <section className="mb-5">
          <h3 className="mb-3 text-sm font-bold text-slate-800">
            Schedule a seller reminder
          </h3>
          <FollowUpScheduler
            targetType="sellerAssignmentId"
            targets={sellerFollowUpTargets}
          />
        </section>
      ) : null}
      {module === "customers" && section === "customer-follow-ups" ? (
        <section className="mb-5">
          <h3 className="mb-3 text-sm font-bold text-slate-800">
            Schedule a customer reminder
          </h3>
          <FollowUpScheduler
            targetType="customerInquiryId"
            targets={customerFollowUpTargets}
          />
        </section>
      ) : null}
      {module === "messages" && section === "support-tickets" ? (
        <section className="mb-5">
          <h3 className="mb-3 text-sm font-bold text-slate-800">
            Chat with Support
          </h3>
          <SupportWhatsAppChooser contacts={supportContacts} />
        </section>
      ) : null}
      {module === "profile" &&
      profileFormData &&
      section === "personal-information" ? (
        <section className="mb-5">
          <AgentProfileForm initial={profileFormData} />
        </section>
      ) : null}
      {module === "profile" &&
      profileFormData &&
      section === "profile-photo" ? (
        <section className="mb-5">
          <AgentProfilePhotoUpload
            initialUrl={profileFormData.profilePhotoUrl || null}
          />
        </section>
      ) : null}
      {module === "profile" &&
      profileRequestData &&
      ["personal-information", "location"].includes(section) ? (
        <section className="mb-5">
          <AgentProfileChangeRequestForm
            initial={profileRequestData}
            requests={profileChangeRequestHistory}
          />
        </section>
      ) : null}
      {module === "settings" &&
      section === "account-settings" &&
      profileFormData ? (
        <section className="mb-5">
          <AgentProfileForm initial={profileFormData} />
        </section>
      ) : null}
      {module === "settings" &&
      section === "location" &&
      profileRequestData ? (
        <section className="mb-5">
          <AgentProfileChangeRequestForm
            initial={profileRequestData}
            requests={profileChangeRequestHistory}
          />
        </section>
      ) : null}
      {module === "settings" && section === "password-security" ? (
        <section className="mb-5">
          <AgentPasswordForm />
        </section>
      ) : null}
      {module === "settings" && section === "notifications" ? (
        <section className="mb-5">
          <AgentNotificationPreferencesForm initial={notificationPreferences} />
        </section>
      ) : null}
      {module === "settings" && section === "two-factor" ? (
        <section className="mb-5">
          <AgentTwoFactorForm />
        </section>
      ) : null}
      {module === "settings" && section === "sessions" ? (
        <section className="mb-5 grid gap-3">
          {sessionRecords.length ? sessionRecords.map((session) => (
            <article
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
              key={session.id}
            >
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Login session
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Signed in {safeDate(session.createdAt)} · Expires {safeDate(session.expiresAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  aria-label="View login session"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  href={`/agent/settings/${encodeURIComponent(session.id)}?section=sessions`}
                >
                  View
                </Link>
                <AgentSessionRevokeButton
                  isCurrent={session.isCurrent}
                  sessionId={session.id}
                />
              </div>
            </article>
          )) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
              No active sessions.
            </p>
          )}
        </section>
      ) : null}
      {isSellerOverview ||
      isListingOverview ||
      isDealOverview ||
      isCustomerOverview ||
      isBalanceOverview ||
      isMessageOverview ||
      isNotificationOverview ||
      isProfileOverview ||
      isSettingsOverview ||
      (module === "settings" && section === "sessions") ? null : (
        module === "messages" && section === "seller-messages" ? (
          <AgentMessageCenter
            conversations={sellerMessageThreads}
            participant="agent"
            participantId={agent.id}
          />
        ) : module === "messages" && section === "customer-messages" ? (
          <AgentMessageCenter
            conversations={customerMessageThreads}
            participant="agent"
            participantId={agent.id}
          />
        ) : (
          <AgentDataTable columns={columns} rows={rows.slice(0, pageSize)} />
        )
      )}
      {!isSellerOverview &&
      !isListingOverview &&
      !isDealOverview &&
      !isCustomerOverview &&
      !isBalanceOverview &&
      !isMessageOverview &&
      !isNotificationOverview &&
      !isProfileOverview &&
      !isSettingsOverview &&
      !(module === "settings" && section === "sessions") &&
      total > 0 ? (
        <p className="mt-3 text-xs text-slate-500">
          Showing {Math.min(skip + 1, total)}–{Math.min(skip + rows.length, total)} of {total}
        </p>
      ) : null}
      {!isSellerOverview &&
      !isListingOverview &&
      !isDealOverview &&
      !isCustomerOverview &&
      !isBalanceOverview &&
      !isMessageOverview &&
      !isNotificationOverview &&
      !isProfileOverview &&
      !isSettingsOverview &&
      !(module === "settings" && section === "sessions") &&
      total > pageSize ? (
        <AgentPagination
          filters={
            module === "listings"
              ? [
                  { name: "category", value: listingCategoryFilter },
                  { name: "type", value: listingTypeFilter },
                ]
              : undefined
          }
          hasNext={hasNext}
          page={page}
          query={search}
          section={section}
        />
      ) : null}
    </AgentShell>
  );
}

export default AgentModulePage;
