import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getPrisma } from "@/lib/prisma";
import {
  countMongoSupportThreads,
  findMongoSupportThreads,
} from "@/lib/mongo-support";
import {
  AdminBarChart,
  AdminDonutChart,
  type DonutSlice,
} from "../admin-charts";
import AdminShell from "../admin-shell";
import AdminStatCard from "../admin-stat-card";
import ViewRecordLink from "../view-record-link";
import SellerStatusActions from "./seller-status-actions";

const sellerStatuses = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
type SellerStatus = (typeof sellerStatuses)[number];
const listingStatuses = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SOLD",
  "RENTED",
  "EXPIRED",
  "SUSPENDED",
] as const;
const paymentStatuses = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;
const supportStatuses = ["OPEN", "IN_PROGRESS", "RESOLVED"] as const;
type SearchParams = Promise<{
  page?: string;
  q?: string;
  section?: string;
  sellerId?: string;
  status?: string;
}>;

const sellerSections = [
  "overview",
  "registration",
  "assignment",
  "listings",
  "payments",
  "all-info",
  "messages",
  "support",
  "location",
  "audit",
] as const;
type SellerSection = (typeof sellerSections)[number] | "all";
const sellerSectionLabels: Record<SellerSection, string> = {
  all: "All Sellers",
  overview: "Seller Overview",
  registration: "Seller Registration",
  assignment: "Seller–Agent Assignment",
  listings: "Seller Listings",
  payments: "Seller Payments",
  "all-info": "Seller All Info",
  messages: "Seller Messages",
  support: "Seller Support",
  location: "Seller Location",
  audit: "Seller Audit",
};

const pageSize = 15;
const statusLabels: Record<SellerStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};
const statusColors: Record<SellerStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-violet-50 text-violet-700",
};

function isSellerStatus(value: string): value is SellerStatus {
  return sellerStatuses.some((status) => status === value);
}

function isPaymentStatus(
  value: string,
): value is (typeof paymentStatuses)[number] {
  return paymentStatuses.some((status) => status === value);
}

function isSupportStatus(
  value: string,
): value is (typeof supportStatuses)[number] {
  return supportStatuses.some((status) => status === value);
}

function isListingStatus(
  value: string,
): value is (typeof listingStatuses)[number] {
  return listingStatuses.some((status) => status === value);
}

function isSellerSection(value: string): value is SellerSection {
  return value === "all" || sellerSections.some((section) => section === value);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function formatMoney(
  amount: { toString(): string } | number,
  currency = "RWF",
) {
  const numeric = typeof amount === "number" ? amount : Number(amount.toString());
  return `${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(numeric) ? numeric : 0)} ${currency}`;
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function SellerManagement({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!(await hasAdminPermission(admin.id, "sellers.manage"))) {
    redirect("/admin");
  }
  const [canViewPayments, canViewMessages, canViewAudit] = await Promise.all([
    hasAdminPermission(admin.id, "payments.manage"),
    hasAdminPermission(admin.id, "messages.manage"),
    hasAdminPermission(admin.id, "audit.view"),
  ]);

  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100) ?? "";
  const section =
    params.section && isSellerSection(params.section)
      ? params.section
      : "all";
  const selectedSellerId = params.sellerId?.trim().slice(0, 100) ?? "";
  const selectedStatus =
    params.status && isSellerStatus(params.status)
      ? params.status
      : section === "registration"
        ? "PENDING"
        : undefined;
  const selectedPaymentStatus =
    params.status && isPaymentStatus(params.status) ? params.status : undefined;
  const selectedListingStatus =
    params.status && isListingStatus(params.status) ? params.status : undefined;
  const selectedSupportStatus =
    params.status && isSupportStatus(params.status) ? params.status : undefined;
  const sectionStatus =
    section === "listings"
      ? selectedListingStatus
      : section === "payments"
      ? selectedPaymentStatus
      : section === "messages" || section === "support"
        ? selectedSupportStatus
        : selectedStatus;
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const where = {
    role: "SELLER" as const,
    ...(selectedSellerId ? { id: selectedSellerId } : {}),
    ...(selectedStatus ? { sellerStatus: selectedStatus } : {}),
    ...(section === "assignment" ? { sellerStatus: "APPROVED" as const } : {}),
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
          ],
        }
      : {}),
  };
  const listingWhere = {
    sellerId: selectedSellerId ? selectedSellerId : { not: null },
    ...(selectedListingStatus ? { status: selectedListingStatus } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" as const } },
            { location: { contains: query, mode: "insensitive" as const } },
            {
              seller: {
                is: {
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
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };
  const paymentWhere: Prisma.PaymentWhereInput = {
    ...(selectedSellerId ? { payerId: selectedSellerId } : {}),
    payer: {
      is: {
        role: "SELLER" as const,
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
              ],
            }
          : {}),
      },
    },
    purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
    ...(selectedPaymentStatus ? { status: selectedPaymentStatus } : {}),
  };
  const prisma = getPrisma();
  const matchingSellerIds = query
    ? await prisma.marketplaceUser.findMany({
        where: {
          role: "SELLER",
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            { phone: { contains: query, mode: "insensitive" } },
            { country: { contains: query, mode: "insensitive" } },
            { province: { contains: query, mode: "insensitive" } },
            { district: { contains: query, mode: "insensitive" } },
            { sector: { contains: query, mode: "insensitive" } },
            { cell: { contains: query, mode: "insensitive" } },
            { village: { contains: query, mode: "insensitive" } },
          ],
        },
        select: { id: true },
        take: 10_000,
      })
    : [];
  const supportWhere = {
    $and: [
      { $or: [{ channel: "SELLER" }, { sellerId: { $ne: null } }] },
      ...(selectedSellerId ? [{ sellerId: selectedSellerId }] : []),
      ...(selectedSupportStatus ? [{ status: selectedSupportStatus }] : []),
      ...(query
        ? [{
            $or: [
              {
                subject: {
                  $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
                  $options: "i",
                },
              },
              ...(matchingSellerIds.length
                ? [{ sellerId: { $in: matchingSellerIds.map(({ id }) => id) } }]
                : []),
            ],
          }]
        : []),
    ],
  };
  const auditWhere = {
    resourceType: { in: ["seller", "Seller", "SELLER"] },
    ...(selectedSellerId ? { resourceId: selectedSellerId } : {}),
    ...(query
      ? {
          OR: [
            { action: { contains: query, mode: "insensitive" as const } },
            { resourceId: { contains: query, mode: "insensitive" as const } },
            { actorName: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const monthlyStartDate = new Date();
  monthlyStartDate.setDate(1);
  monthlyStartDate.setHours(0, 0, 0, 0);
  monthlyStartDate.setMonth(monthlyStartDate.getMonth() - 5);
  const [
    sellerCount,
    totalCount,
    pendingCount,
    approvedCount,
    rejectedCount,
    activeCount,
    inactiveCount,
    unassignedCount,
    sellerListingCount,
    sellerStatusCounts,
    provinceCounts,
    sellerListingTypeCounts,
    recentSellerRegistrations,
    sellerFeesPaid,
    sellerFeesPending,
    sellerFeeSettings,
    sellerPayments,
    sellerPaymentsCount,
    sellerSupportThreadDocuments,
    sellerSupportThreadsCount,
    sellerAuditEvents,
    sellerAuditEventsCount,
    sellers,
    sellerListingsCount,
    sellerListings,
  ] = await Promise.all([
    prisma.marketplaceUser.count({ where: { role: "SELLER" } }),
    prisma.marketplaceUser.count({ where }),
    prisma.marketplaceUser.count({
      where: { role: "SELLER", sellerStatus: "PENDING" },
    }),
    prisma.marketplaceUser.count({
      where: { role: "SELLER", sellerStatus: "APPROVED" },
    }),
    prisma.marketplaceUser.count({
      where: { role: "SELLER", sellerStatus: "REJECTED" },
    }),
    prisma.marketplaceUser.count({
      where: { role: "SELLER", isActive: true },
    }),
    prisma.marketplaceUser.count({
      where: { role: "SELLER", isActive: false },
    }),
    prisma.marketplaceUser.count({
      where: {
        role: "SELLER",
        sellerStatus: "APPROVED",
        assignments: { none: { status: "ACTIVE" } },
      },
    }),
    prisma.marketplaceUser.count({
      where: { role: "SELLER", listings: { some: {} } },
    }),
    prisma.marketplaceUser.groupBy({
      by: ["sellerStatus"],
      where: { role: "SELLER" },
      _count: { _all: true },
    }),
    prisma.marketplaceUser.groupBy({
      by: ["province"],
      where: { role: "SELLER" },
      _count: { _all: true },
      orderBy: { _count: { province: "desc" } },
      take: 8,
    }),
    prisma.listing.groupBy({
      by: ["listingType"],
      where: { sellerId: { not: null } },
      _count: { _all: true },
    }),
    prisma.marketplaceUser.findMany({
      where: {
        role: "SELLER",
        createdAt: { gte: monthlyStartDate },
      },
      select: { createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.payment.aggregate({
      where: canViewPayments ? {
        payer: { role: "SELLER" },
        purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
        status: "COMPLETED",
        currency: "RWF",
      } : { id: "" },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: canViewPayments ? {
        payer: { role: "SELLER" },
        purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
        status: "PENDING",
        currency: "RWF",
      } : { id: "" },
      _sum: { amount: true },
    }),
    prisma.systemSetting.findMany({
      where: canViewPayments
        ? {
            key: {
              in: ["listing_sale_fee_rwf", "listing_rental_fee_rwf"],
            },
          }
        : { key: "" },
      select: { key: true, value: true },
    }),
    prisma.payment.findMany({
      where: canViewPayments ? paymentWhere : { id: "" },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: 15,
      select: {
        id: true,
        amount: true,
        currency: true,
        purpose: true,
        status: true,
        method: true,
        reference: true,
        paidAt: true,
        createdAt: true,
        payer: { select: { id: true, name: true, phone: true } },
      },
    }),
    prisma.payment.count({
      where: canViewPayments ? paymentWhere : { id: "" },
    }),
    canViewMessages
      ? findMongoSupportThreads(supportWhere, {
          skip: (page - 1) * pageSize,
          limit: 15,
        })
      : Promise.resolve([]),
    canViewMessages
      ? countMongoSupportThreads(supportWhere)
      : Promise.resolve(0),
    prisma.adminAuditEvent.findMany({
      where: canViewAudit ? auditWhere : { id: "" },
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
    }),
    prisma.adminAuditEvent.count({
      where: canViewAudit ? auditWhere : { id: "" },
    }),
    prisma.marketplaceUser.findMany({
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
        sellerStatus: true,
        country: true,
        province: true,
        district: true,
        sector: true,
        cell: true,
        village: true,
        createdAt: true,
        assignments: {
          where: { status: "ACTIVE" },
          take: 1,
          select: {
            agentId: true,
            assignedAt: true,
            agent: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
        _count: { select: { listings: true } },
      },
    }),
    prisma.listing.count({ where: listingWhere }),
    prisma.listing.findMany({
      where: listingWhere,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        title: true,
        category: true,
        listingType: true,
        price: true,
        location: true,
        status: true,
        createdAt: true,
        seller: { select: { id: true, name: true, phone: true } },
        assignedAgent: { select: { id: true, name: true } },
      },
    }),
  ]);
  const supportSellerIds = Array.from(
    new Set(
      sellerSupportThreadDocuments
        .map((thread) => thread.sellerId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const supportListingIds = Array.from(
    new Set(
      sellerSupportThreadDocuments
        .map((thread) => thread.listingId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const supportAdminIds = Array.from(
    new Set(
      sellerSupportThreadDocuments
        .map((thread) => thread.assignedAdminId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const [supportSellers, supportListings, supportAdmins] = await Promise.all([
    supportSellerIds.length
      ? prisma.marketplaceUser.findMany({
          where: { id: { in: supportSellerIds } },
          select: { id: true, name: true, phone: true },
        })
      : [],
    supportListingIds.length
      ? prisma.listing.findMany({
          where: { id: { in: supportListingIds } },
          select: { id: true, title: true },
        })
      : [],
    supportAdminIds.length
      ? prisma.adminUser.findMany({
          where: { id: { in: supportAdminIds } },
          select: { id: true, name: true },
        })
      : [],
  ]);
  const supportSellersById = new Map(
    supportSellers.map((seller) => [seller.id, seller]),
  );
  const supportListingsById = new Map(
    supportListings.map((listing) => [listing.id, listing]),
  );
  const supportAdminsById = new Map(
    supportAdmins.map((supportAdmin) => [supportAdmin.id, supportAdmin]),
  );
  const sellerSupportThreads = sellerSupportThreadDocuments.map((thread) => ({
    ...thread,
    seller: thread.sellerId
      ? supportSellersById.get(thread.sellerId) ?? null
      : null,
    listing: thread.listingId
      ? supportListingsById.get(thread.listingId) ?? null
      : null,
    assignedAdmin: thread.assignedAdminId
      ? supportAdminsById.get(thread.assignedAdminId) ?? null
      : null,
  }));
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, pageCount);
  const sectionRecordCount =
    section === "listings"
      ? sellerListingsCount
      : section === "payments"
        ? sellerPaymentsCount
        : section === "messages" || section === "support"
          ? sellerSupportThreadsCount
          : section === "audit"
            ? sellerAuditEventsCount
            : totalCount;
  const sectionPageCount = Math.max(
    1,
    Math.ceil(sectionRecordCount / pageSize),
  );
  const sectionCurrentPage = Math.min(page, sectionPageCount);
  const assignmentMetrics =
    section === "assignment" && sellers.length
      ? await (async () => {
          const sellerIds = sellers.map((seller) => seller.id);
          const currentAgentIds = sellers.flatMap((seller) =>
            seller.assignments.map((assignment) => assignment.agentId),
          );
          const currentAgentBySeller = new Map(
            sellers.map((seller) => [
              seller.id,
              seller.assignments[0]?.agentId ?? null,
            ]),
          );
          const listingRows = await prisma.listing.findMany({
            where: { sellerId: { in: sellerIds } },
            select: { id: true, sellerId: true },
          });
          const listingSellerById = new Map(
            listingRows.map((listing) => [listing.id, listing.sellerId]),
          );
          const [inquiryGroups, completionGroups] = await Promise.all([
            listingRows.length && currentAgentIds.length
              ? prisma.customerInquiry.groupBy({
                  by: ["listingId", "assignedAgentId"],
                  where: {
                    listingId: { in: listingRows.map((listing) => listing.id) },
                    assignedAgentId: { in: currentAgentIds },
                  },
                  _count: { _all: true },
                })
              : Promise.resolve([]),
            prisma.propertyTransaction.groupBy({
              by: ["sellerId"],
              where: { sellerId: { in: sellerIds }, status: "COMPLETED" },
              _count: { _all: true },
            }),
          ]);
          const inquiriesBySeller = new Map<string, number>();
          for (const group of inquiryGroups) {
            if (!group.listingId || !group.assignedAgentId) continue;
            const sellerId = listingSellerById.get(group.listingId);
            if (
              !sellerId ||
              currentAgentBySeller.get(sellerId) !== group.assignedAgentId
            ) {
              continue;
            }
            inquiriesBySeller.set(
              sellerId,
              (inquiriesBySeller.get(sellerId) ?? 0) + group._count._all,
            );
          }
          return {
            inquiriesBySeller,
            completionsBySeller: new Map(
              completionGroups.map((group) => [
                group.sellerId,
                group._count._all,
              ]),
            ),
          };
        })()
      : null;
  const sellerStatusSlices: DonutSlice[] = sellerStatuses.map((status) => ({
    label: statusLabels[status],
    count:
      sellerStatusCounts.find((entry) => entry.sellerStatus === status)?._count
        ._all ?? 0,
    color:
      status === "PENDING"
        ? "#f2cb19"
        : status === "APPROVED"
          ? "#80c813"
          : status === "REJECTED"
            ? "#ef4444"
            : "#8b5cf6",
  }));
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    year: "2-digit",
    timeZone: "Africa/Kigali",
  });
  const monthlySellerItems = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const value = recentSellerRegistrations.filter((seller) => {
      const created = seller.createdAt;
      return (
        `${created.getFullYear()}-${created.getMonth()}` === key
      );
    }).length;
    return {
      label: monthFormatter.format(date),
      value,
      color: "#1768ac",
    };
  });
  const provinceSellerItems = provinceCounts.map((entry) => ({
    label: entry.province || "Not set",
    value: entry._count._all,
    color: "#80c813",
  }));
  const sellerListingTypeSlices: DonutSlice[] = [
    {
      label: "For sale",
      count:
        sellerListingTypeCounts.find((entry) => entry.listingType === "SALE")
          ?._count._all ?? 0,
      color: "#1768ac",
    },
    {
      label: "For rent",
      count:
        sellerListingTypeCounts.find((entry) => entry.listingType === "RENT")
          ?._count._all ?? 0,
      color: "#80c813",
    },
  ];
  const sellerFeeSlices: DonutSlice[] = [
    {
      label: "Paid",
      count: Number(sellerFeesPaid._sum.amount ?? 0),
      color: "#80c813",
    },
    {
      label: "Pending",
      count: Number(sellerFeesPending._sum.amount ?? 0),
      color: "#f2cb19",
    },
  ];

  function pageHref(nextPage: number) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (selectedSellerId) search.set("sellerId", selectedSellerId);
    if (sectionStatus) search.set("status", sectionStatus);
    if (section !== "all") search.set("section", section);
    search.set("page", String(nextPage));
    return `/admin/sellers?${search.toString()}`;
  }

  function sectionPagination() {
    if (sectionPageCount <= 1) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-sm sm:px-6">
        <p className="text-slate-500">
          Page {sectionCurrentPage} of {sectionPageCount}
        </p>
        <div className="flex gap-2">
          {sectionCurrentPage > 1 ? (
            <Link
              className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50"
              href={pageHref(sectionCurrentPage - 1)}
            >
              Previous
            </Link>
          ) : null}
          {sectionCurrentPage < sectionPageCount ? (
            <Link
              className="rounded-lg bg-[#073b70] px-3 py-2 font-semibold text-white hover:bg-[#0b4d8c]"
              href={pageHref(sectionCurrentPage + 1)}
            >
              Next
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const notice =
    section === "payments" && !canViewPayments
      ? "You do not have permission to view seller payments."
      : (section === "messages" || section === "support") && !canViewMessages
        ? "You do not have permission to view seller conversations."
        : section === "audit" && !canViewAudit
          ? "You do not have permission to view seller audit records."
          : null;
  const configuredSellerFee = (key: string) => {
    const rawValue = sellerFeeSettings.find((setting) => setting.key === key)
      ?.value;
    const amount = rawValue === undefined ? Number.NaN : Number(rawValue);
    return Number.isFinite(amount) && amount >= 0
      ? formatMoney(amount)
      : "Not configured";
  };

  return (
    <AdminShell
      active="sellers"
      currentSubsection={section}
      adminName={admin.name}
      breadcrumb="ILS Admin / Sellers"
      title="Seller Management"
    >
      {notice ? (
        <section
          aria-live="polite"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">
            {sellerSectionLabels[section]}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{notice}</p>
        </section>
      ) : null}
      {!notice ? (
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            {sellerSectionLabels[section]}
          </h2>
        </div>
      ) : null}
      <div
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        hidden={Boolean(notice) || section !== "overview"}
      >
        {[
          {
            label: "Total sellers",
            value: sellerCount,
            icon: "users" as const,
            tone: "blue" as const,
          },
          {
            label: "Approved sellers",
            value: approvedCount,
            icon: "check" as const,
            tone: "green" as const,
          },
          {
            label: "Pending approval",
            value: pendingCount,
            icon: "clock" as const,
            tone: "yellow" as const,
          },
          {
            label: "Rejected sellers",
            value: rejectedCount,
            icon: "clock" as const,
            tone: "violet" as const,
          },
          {
            label: "Active sellers",
            value: activeCount,
            icon: "users" as const,
            tone: "green" as const,
          },
          {
            label: "Inactive sellers",
            value: inactiveCount,
            icon: "users" as const,
            tone: "violet" as const,
          },
          ...(canViewPayments
            ? [
                {
                  label: "Seller fees paid",
                  value: formatMoney(Number(sellerFeesPaid._sum.amount ?? 0)),
                  icon: "check" as const,
                  tone: "green" as const,
                },
                {
                  label: "Seller fees pending",
                  value: formatMoney(Number(sellerFeesPending._sum.amount ?? 0)),
                  icon: "clock" as const,
                  tone: "yellow" as const,
                },
              ]
            : []),
          {
            label: "Sellers with agent",
            value: approvedCount - unassignedCount,
            icon: "agent" as const,
            tone: "blue" as const,
          },
          {
            label: "Unassigned sellers",
            value: unassignedCount,
            icon: "agent" as const,
            tone: "violet" as const,
          },
        ].map((item) => (
            <AdminStatCard {...item} key={item.label} />
          ))}
      </div>

        <section
          aria-label="Seller status overview"
          className="mt-6 grid gap-5 lg:grid-cols-2"
          hidden={Boolean(notice) || section !== "overview"}
        >
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Registration status
            </h3>
            <div className="mt-6">
              <AdminDonutChart
                centerLabel="sellers"
                slices={sellerStatusSlices}
              />
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Seller workflows</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                {
                  label: "Review registrations",
                  detail: `${pendingCount.toLocaleString()} pending`,
                  href: "/admin/sellers?section=registration",
                },
                {
                  label: "Assign an agent",
                  detail: `${unassignedCount.toLocaleString()} approved sellers unassigned`,
                  href: "/admin/sellers?section=assignment",
                },
                {
                  label: "Review seller listings",
                  detail: `${sellerListingCount.toLocaleString()} sellers`,
                  href: "/admin/sellers?section=listings",
                },
                {
                  label: "Browse all information",
                  detail: `${sellerCount.toLocaleString()} seller records`,
                  href: "/admin/sellers?section=all-info",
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
                  <span className="mt-1 block text-xs text-slate-500">
                    {item.detail}
                  </span>
                </Link>
              ))}
            </div>
          </article>
        </section>

        <section
          aria-label="Seller growth and location charts"
          className="mt-6 grid gap-5 lg:grid-cols-2"
          hidden={Boolean(notice) || section !== "overview"}
        >
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              New sellers by month
            </h3>
            <div className="mt-5">
              <AdminBarChart items={monthlySellerItems} />
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Sellers by province
            </h3>
            <div className="mt-5">
              {provinceSellerItems.length > 0 ? (
                <AdminBarChart items={provinceSellerItems} />
              ) : (
                <p className="py-16 text-center text-sm text-slate-500">
                  Province details are not available.
                </p>
              )}
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              Seller listings by type
            </h3>
            <div className="mt-6">
              <AdminDonutChart
                centerLabel="listings"
                slices={sellerListingTypeSlices}
              />
            </div>
          </article>
          {canViewPayments ? (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">
                Seller listing fees
              </h3>
              <div className="mt-6">
                <AdminDonutChart centerLabel="RWF" slices={sellerFeeSlices} />
              </div>
            </article>
          ) : null}
        </section>

        <section
          className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          hidden={Boolean(notice) || section === "overview"}
        >
          <div className="border-b border-slate-200 px-5 pt-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {section === "registration"
                    ? "Registration queue"
                    : section === "assignment"
                      ? "Seller assignment coverage"
                      : section === "listings"
                        ? "Seller listings"
                        : section === "all-info"
                          ? "Complete seller information"
                          : "Registered sellers"}
                </h2>
              </div>
              <span className="text-sm text-slate-500">
                {sectionRecordCount.toLocaleString()} records
              </span>
            </div>
          </div>

          <form
            action="/admin/sellers"
            className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"
            method="get"
          >
            {section !== "all" ? (
              <input name="section" type="hidden" value={section} />
            ) : null}
            <label className="sr-only" htmlFor="seller-search">
              Search sellers
            </label>
            <input
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm"
              defaultValue={query}
              id="seller-search"
              maxLength={100}
              name="q"
              placeholder="Search name, phone, email or location"
              type="search"
            />
            {section !== "audit" ? (
              <>
                <label className="sr-only" htmlFor="seller-status-filter">
                  Filter by status
                </label>
                <select
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
                  defaultValue={sectionStatus ?? ""}
                  id="seller-status-filter"
                  name="status"
                >
                  <option value="">All statuses</option>
                  {(section === "listings"
                    ? listingStatuses
                    : section === "payments"
                    ? paymentStatuses
                    : section === "messages" || section === "support"
                      ? supportStatuses
                      : sellerStatuses
                  ).map((status) => (
                    <option key={status} value={status}>
                      {humanize(status)}
                    </option>
                  ))}
                </select>
              </>
            ) : null}
            <button
              className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white transition hover:bg-[#0b4d8c]"
              type="submit"
            >
              Search
            </button>
          </form>

          {section === "payments" && canViewPayments ? (
            <div className="grid gap-3 border-b border-slate-100 bg-slate-50 p-5 sm:grid-cols-2 sm:px-6">
              <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                Listing sale fee
                <span className="mt-1 block text-base font-bold text-slate-900">
                  {configuredSellerFee("listing_sale_fee_rwf")}
                </span>
              </p>
              <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                Listing rental fee
                <span className="mt-1 block text-base font-bold text-slate-900">
                  {configuredSellerFee("listing_rental_fee_rwf")}
                </span>
              </p>
            </div>
          ) : null}

          {section === "listings" ? (
            <div className="overflow-x-auto">
              {sellerListings.length > 0 ? (
                <>
                  <table className="admin-data-table w-full min-w-[1050px] text-left">
                    <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5 sm:px-6">Listing</th>
                        <th className="px-4 py-3.5">Seller</th>
                        <th className="px-4 py-3.5">Agent</th>
                        <th className="px-4 py-3.5">Price / type</th>
                        <th className="px-4 py-3.5">Location</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-5 py-3.5 sm:px-6">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sellerListings.map((listing) => (
                        <tr className="hover:bg-blue-50/40" key={listing.id}>
                          <td className="px-5 py-4 sm:px-6">
                            <span className="block text-sm font-semibold text-slate-800">{listing.title}</span>
                            <span className="mt-1 block text-xs text-slate-500">
                              {[listing.category, formatDate(listing.createdAt)].filter(Boolean).join(" · ")}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            {listing.seller ? (
                              <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/sellers/${listing.seller.id}`}>
                                {listing.seller.name}
                              </Link>
                            ) : <span className="text-sm text-slate-500">Not linked</span>}
                            {listing.seller?.phone ? <span className="mt-1 block text-xs text-slate-500">{listing.seller.phone}</span> : null}
                          </td>
                          <td className="px-4 py-4 text-sm text-slate-700">{listing.assignedAgent?.name ?? "Not assigned"}</td>
                          <td className="px-4 py-4 text-sm text-slate-700">
                            {listing.price ? formatMoney(listing.price) : "Not set"}
                            <span className="mt-1 block text-xs text-slate-500">{listing.listingType === "SALE" ? "For sale" : listing.listingType === "RENT" ? "For rent" : "Not set"}</span>
                          </td>
                          <td className="px-4 py-4 text-sm text-slate-600">{listing.location ?? "Not provided"}</td>
                          <td className="px-4 py-4 text-sm text-slate-700">{humanize(listing.status)}</td>
                          <td className="px-5 py-4 sm:px-6">
                            <ViewRecordLink href={`/admin/listings/${listing.id}`} label="listing" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {sectionPagination()}
                </>
              ) : (
                <div className="px-5 py-14 text-center text-sm text-slate-500">No seller listings found.</div>
              )}
            </div>
          ) : section === "payments" ? (
            <div className="overflow-x-auto">
              {sellerPayments.length > 0 ? (
                <>
                <table className="admin-data-table w-full min-w-[900px] text-left">
                  <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5 sm:px-6">Seller</th>
                      <th className="px-4 py-3.5">Purpose</th>
                      <th className="px-4 py-3.5">Amount</th>
                      <th className="px-4 py-3.5">Method</th>
                      <th className="px-4 py-3.5">Reference</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 sm:px-6">Date</th>
                      <th className="px-5 py-3.5 sm:px-6">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellerPayments.map((payment) => (
                      <tr className="hover:bg-blue-50/40" key={payment.id}>
                        <td className="px-5 py-4 sm:px-6">
                          {payment.payer ? (
                            <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/sellers/${payment.payer.id}`}>
                              {payment.payer.name}
                            </Link>
                          ) : <span className="text-sm text-slate-700">Unknown seller</span>}
                          {payment.payer?.phone ? <span className="mt-1 block text-xs text-slate-500">{payment.payer.phone}</span> : null}
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-700">
                          {payment.purpose === "LISTING_SALE_FEE" ? "Listing sale fee" : "Listing rental fee"}
                        </td>
                        <td className="px-4 py-4 text-sm font-bold text-slate-800">{formatMoney(payment.amount, payment.currency)}</td>
                        <td className="px-4 py-4 text-sm text-slate-700">{humanize(payment.method)}</td>
                        <td className="px-4 py-4 text-xs text-slate-500">{payment.reference ?? "No reference"}</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${payment.status === "COMPLETED" ? "bg-emerald-50 text-emerald-800" : payment.status === "FAILED" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                            {payment.status.charAt(0) + payment.status.slice(1).toLowerCase()}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-500 sm:px-6">{formatDate(payment.paidAt ?? payment.createdAt)}</td>
                        <td className="px-5 py-4 sm:px-6"><ViewRecordLink href={`/admin/payments/${payment.id}`} label="payment" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {sectionPagination()}
                </>
              ) : (
                <div className="px-5 py-14 text-center text-sm text-slate-500">No seller listing fees found.</div>
              )}
            </div>
          ) : section === "messages" || section === "support" ? (
            <div className="overflow-x-auto">
              {sellerSupportThreads.length > 0 ? (
                <>
                <table className="admin-data-table w-full min-w-[1100px] text-left">
                  <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5 sm:px-6">Seller / subject</th>
                      <th className="px-4 py-3.5">Channel</th>
                      <th className="px-4 py-3.5">Listing</th>
                      <th className="px-4 py-3.5">Assigned staff</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Updated</th>
                      <th className="px-5 py-3.5 sm:px-6">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellerSupportThreads.map((thread) => (
                      <tr className="hover:bg-blue-50/40" key={thread.id}>
                        <td className="px-5 py-4 sm:px-6">
                          {thread.seller ? (
                            <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/sellers/${thread.seller.id}`}>{thread.seller.name}</Link>
                          ) : <span className="text-sm font-semibold text-slate-800">Seller conversation</span>}
                          <span className="mt-1 block text-xs text-slate-500">{thread.subject}</span>
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-600">{thread.channel}</td>
                        <td className="px-4 py-4 text-sm text-slate-600">
                          {thread.listing ? (
                            <Link className="text-[#1768ac] hover:underline" href={`/admin/listings/${thread.listing.id}`}>{thread.listing.title}</Link>
                          ) : "—"}
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-600">{thread.assignedAdmin?.name ?? "Unassigned"}</td>
                        <td className="px-4 py-4 text-sm text-slate-700">{humanize(thread.status)}</td>
                        <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-500">{formatDate(thread.updatedAt)}</td>
                        <td className="px-5 py-4 sm:px-6">
                          <ViewRecordLink href={`/admin/messages/${thread.id}`} label="conversation" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {sectionPagination()}
                </>
              ) : (
                <div className="px-5 py-14 text-center text-sm text-slate-500">No seller conversations or support requests found.</div>
              )}
            </div>
          ) : section === "location" ? (
            <div className="overflow-x-auto">
              {sellers.length > 0 ? (
                <>
                <table className="admin-data-table w-full min-w-[900px] text-left">
                  <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                    <tr><th className="px-5 py-3.5 sm:px-6">Seller</th><th className="px-4 py-3.5">Province</th><th className="px-4 py-3.5">District</th><th className="px-4 py-3.5">Sector / Cell</th><th className="px-5 py-3.5 sm:px-6">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellers.map((seller) => (
                      <tr className="hover:bg-blue-50/40" key={seller.id}>
                        <td className="px-5 py-4 sm:px-6"><span className="block text-sm font-semibold text-slate-800">{seller.name}</span><span className="mt-1 block text-xs text-slate-500">{seller.phone ?? seller.email ?? "No contact"}</span></td>
                        <td className="px-4 py-4 text-sm text-slate-700">{seller.province ?? "Not provided"}</td>
                        <td className="px-4 py-4 text-sm text-slate-700">{seller.district ?? "Not provided"}</td>
                        <td className="px-4 py-4 text-sm text-slate-700">{[seller.sector, seller.cell, seller.village].filter(Boolean).join(" · ") || "Not provided"}</td>
                        <td className="px-5 py-4 sm:px-6"><ViewRecordLink href={`/admin/sellers/${seller.id}`} label="seller location" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {sectionPagination()}
                </>
              ) : (
                <div className="px-5 py-14 text-center text-sm text-slate-500">Seller location details are not available.</div>
              )}
            </div>
          ) : section === "audit" ? (
            <div className="overflow-x-auto">
              {sellerAuditEvents.length > 0 ? (
                <>
                <p className="border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs leading-5 text-slate-600 sm:px-6">
                  Includes seller registrations and sign-ins, plus admin status and assignment changes. Seller location is not collected by this system.
                </p>
                <table className="admin-data-table w-full min-w-[900px] text-left">
                  <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                    <tr><th className="px-5 py-3.5 sm:px-6">User</th><th className="px-4 py-3.5">Action</th><th className="px-4 py-3.5">Record</th><th className="px-4 py-3.5">IP address</th><th className="px-4 py-3.5">Device</th><th className="px-4 py-3.5">Date</th><th className="px-5 py-3.5 sm:px-6">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellerAuditEvents.map((event) => (
                      <tr className="hover:bg-blue-50/40" key={event.id}>
                        <td className="px-5 py-4 text-sm font-semibold text-slate-800 sm:px-6">{event.admin?.name ?? event.actorName ?? "System"}</td>
                        <td className="px-4 py-4 text-sm text-slate-700">{humanize(event.action)}</td>
                        <td className="px-4 py-4 text-xs text-slate-500">{event.resourceId ?? "—"}</td>
                        <td className="px-4 py-4 text-xs text-slate-500">{event.ipAddress ?? "Not recorded"}</td>
                        <td className="max-w-48 truncate px-4 py-4 text-xs text-slate-500" title={event.userAgent ?? undefined}>{event.userAgent ?? "Not recorded"}</td>
                        <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-500">{formatDate(event.createdAt)}</td>
                        <td className="px-5 py-4 sm:px-6"><ViewRecordLink href={`/admin/audit/${event.id}`} label="audit event" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {sectionPagination()}
                </>
              ) : (
                <div className="px-5 py-14 text-center text-sm text-slate-500">No recorded seller audit events.</div>
              )}
            </div>
          ) : sellers.length > 0 ? (
            <>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="admin-data-table w-full min-w-[980px] text-left">
                  <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5 sm:px-6">Seller</th>
                      <th className="px-4 py-3.5">Agent</th>
                      {section === "assignment" ? (
                        <>
                          <th className="px-4 py-3.5">Customer inquiries</th>
                          <th className="px-4 py-3.5">Completed</th>
                          <th className="px-4 py-3.5">Assignment</th>
                        </>
                      ) : null}
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-4 py-3.5">Listings</th>
                      <th className="px-4 py-3.5">Registered</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 sm:px-6">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellers.map((seller) => (
                      <tr
                        className="align-top transition-colors hover:bg-blue-50/40"
                        key={seller.id}
                      >
                        <td className="px-5 py-4 sm:px-6">
                          <Link
                            className="text-sm font-semibold text-[#1768ac] hover:underline"
                            href={`/admin/sellers/${seller.id}`}
                          >
                            {seller.name}
                          </Link>
                          <span className="mt-1 block text-xs text-slate-500">
                            {seller.email ?? "No email"}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {seller.phone ?? "No phone"}
                          </span>
                          <span className="mt-1 block truncate text-[11px] text-slate-400">
                            ID: {seller.publicId}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-700">
                          {seller.assignments[0] ? (
                            <>
                              <span className="font-semibold">
                                {seller.assignments[0].agent.name}
                              </span>
                              {seller.assignments[0].agent.phone ? (
                                <span className="mt-1 block text-xs text-slate-500">
                                  {seller.assignments[0].agent.phone}
                                </span>
                              ) : null}
                              {section === "assignment" ? (
                                <span className="mt-1 block text-xs text-slate-500">
                                  Assigned {formatDate(seller.assignments[0].assignedAt)}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            "Not assigned"
                          )}
                        </td>
                        {section === "assignment" ? (
                          <>
                            <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                              {assignmentMetrics?.inquiriesBySeller.get(seller.id) ?? 0}
                            </td>
                            <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                              {assignmentMetrics?.completionsBySeller.get(seller.id) ?? 0}
                            </td>
                            <td className="px-4 py-4">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${seller.assignments[0] ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
                                {seller.assignments[0] ? "Assigned" : "Unassigned"}
                              </span>
                            </td>
                          </>
                        ) : null}
                        <td className="px-4 py-4 text-sm text-slate-600">
                          {[seller.district, seller.province]
                            .filter(Boolean)
                            .join(", ") || "Not provided"}
                        </td>
                        <td className="px-4 py-4 text-sm font-semibold tabular-nums text-slate-700">
                          {seller._count.listings.toLocaleString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-500">
                          {formatDate(seller.createdAt)}
                        </td>
                        <td className="px-4 py-4">
                          {seller.sellerStatus ? (
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[seller.sellerStatus]}`}
                            >
                              {statusLabels[seller.sellerStatus]}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">
                              Needs review
                            </span>
                          )}
                        </td>
                        <td className="min-w-[220px] px-5 py-4 sm:px-6">
                          <div className="flex items-start gap-2">
                            <ViewRecordLink
                              href={`/admin/sellers/${seller.id}`}
                              label="seller"
                            />
                            {section === "registration" ? (
                              <>
                                <Link
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1768ac] hover:bg-blue-50"
                                  href={`/admin/sellers/${seller.id}`}
                                >
                                  Review
                                </Link>
                                {seller.sellerStatus === "APPROVED" ? (
                                  <Link
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1768ac] hover:bg-blue-50"
                                    href={`/admin/sellers/${seller.id}`}
                                  >
                                    Assign agent
                                  </Link>
                                ) : null}
                              </>
                            ) : null}
                            {section === "assignment" ? (
                              <Link
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1768ac] hover:bg-blue-50"
                                href={`/admin/sellers/${seller.id}`}
                              >
                                {seller.assignments[0]
                                  ? "Change agent"
                                  : "Assign agent"}
                              </Link>
                            ) : (
                              <SellerStatusActions
                                sellerId={seller.id}
                                status={seller.sellerStatus}
                              />
                            )}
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
                No sellers found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Sellers who register will appear here.
              </p>
            </div>
          )}
        </section>
    </AdminShell>
  );
}

export default function SellersPage(props: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f9fc] text-sm text-slate-500">
          Loading seller management...
        </main>
      }
    >
      <SellerManagement searchParams={props.searchParams} />
    </Suspense>
  );
}
