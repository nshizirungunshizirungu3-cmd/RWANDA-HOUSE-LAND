import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
} from "./admin-charts";
import AdminStatCard, {
  type AdminStatIcon,
  type AdminStatTone,
} from "./admin-stat-card";
import AdminMobileMenu from "./admin-mobile-menu";
import AdminSidebar from "./admin-sidebar";
import LogoutButton from "./logout-button";
import ViewRecordLink from "./view-record-link";

const overviewSubNavigation = [
  { id: "overview", label: "Overview", href: "/admin?section=overview" },
  { id: "charts", label: "Charts", href: "/admin?section=charts" },
  {
    id: "activity",
    label: "Recent Activities",
    href: "/admin?section=activity",
  },
  {
    id: "attention",
    label: "Needs Attention",
    href: "/admin?section=attention",
  },
  {
    id: "revenue",
    label: "Payments & Revenue",
    href: "/admin?section=revenue",
  },
] as const;
type OverviewSection = (typeof overviewSubNavigation)[number]["id"];

const overviewSectionLabels: Record<OverviewSection, string> = {
  overview: "Dashboard Overview",
  charts: "Overview Charts",
  activity: "Recent Activities",
  attention: "Needs Attention",
  revenue: "Payments & Revenue",
};

const statStyles: {
  label: string;
  icon: AdminStatIcon;
  tone: AdminStatTone;
}[] = [
  { label: "Total Listings", icon: "home", tone: "blue" },
  { label: "Sold Properties", icon: "check", tone: "green" },
  { label: "Rented Properties", icon: "check", tone: "green" },
  { label: "Total Sellers", icon: "users", tone: "green" },
  { label: "Total Agents", icon: "agent", tone: "green" },
  { label: "Total Customers", icon: "users", tone: "violet" },
  { label: "Pending Approvals", icon: "clock", tone: "yellow" },
];

type ListingStatusSlice = {
  label: string;
  count: number;
  color: string;
};

type ActivityBar = {
  label: string;
  value: number;
  color: string;
};

type RecentActivity = {
  id: string;
  kind: "listing" | "agent" | "seller" | "customer";
  title: string;
  detail: string;
  createdAt: Date;
  tone: string;
};

function formatActivityDate(date: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(date);
}

function OverviewSectionHeading({
  title,
  count,
}: {
  title: string;
  count?: number;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold tracking-tight text-[#092f57]">
        {title}
      </h2>
      {count !== undefined ? (
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
          {count.toLocaleString()} pending
        </span>
      ) : null}
    </div>
  );
}

function ReviewQueueCard({
  title,
  count,
  href,
  items,
}: {
  title: string;
  count: number;
  href: string;
  items: { id: string; label: string; href: string }[];
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold tabular-nums text-amber-800">
          {count.toLocaleString()}
        </span>
      </div>
      {items.length > 0 ? (
        <ul className="divide-y divide-slate-100 px-5">
          {items.map((item) => (
            <li className="py-3" key={item.id}>
              <Link
                className="text-sm font-semibold text-[#1768ac] hover:underline"
                href={item.href}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-6 text-sm text-slate-500">
          No records are waiting for review.
        </p>
      )}
      <div className="border-t border-slate-100 px-5 py-3">
        <Link
          className="text-xs font-semibold text-[#1768ac] hover:underline"
          href={href}
        >
          Open review queue
        </Link>
      </div>
    </article>
  );
}

function RecentListingsCard({
  title,
  href,
  items,
}: {
  title: string;
  href: string;
  items: { id: string; title: string; updatedAt: Date }[];
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        <Link
          className="text-xs font-semibold text-[#1768ac] hover:underline"
          href={href}
        >
          View all
        </Link>
      </div>
      {items.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-100">
          {items.map((item) => (
            <li
              className="flex items-center justify-between gap-3 py-3"
              key={item.id}
            >
              <Link
                className="min-w-0 truncate text-sm font-medium text-slate-700 hover:text-[#1768ac]"
                href={`/admin/listings/${item.id}`}
              >
                {item.title}
              </Link>
              <time
                className="shrink-0 text-xs text-slate-500"
                dateTime={item.updatedAt.toISOString()}
              >
                {formatActivityDate(item.updatedAt)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">
          No recent records.
        </p>
      )}
    </article>
  );
}

async function AdminOverview({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }
  const params = await searchParams;
  const section =
    params.section === "summary"
      ? "overview"
      : overviewSubNavigation.find((item) => item.id === params.section)?.id ??
        "overview";

  const prisma = getPrisma();
  const now = new Date();
  const chartStartDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
  );
  const chartEndDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );
  const [
    listingStatusCounts,
    listingTypeCounts,
    categoryCounts,
    marketplaceCounts,
    agentCounts,
    sellerListingCount,
    agentManagedListingCount,
    recentListings,
    recentAgents,
    recentSellers,
    recentCustomers,
    recentSoldListings,
    recentRentedListings,
    pendingListingQueue,
    pendingSellerQueue,
    pendingAgentQueue,
    monthlyListingDates,
    monthlySellerDates,
    monthlyAgentDates,
    paymentStatusCounts,
    completedPaymentTotals,
    completedPlatformFees,
    agentCommissionTotals,
    recentPayments,
    transactionStatusCounts,
    monthlyPayments,
  ] = await Promise.all([
    prisma.listing.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["listingType"],
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["category"],
      _count: { _all: true },
    }),
    prisma.marketplaceUser.groupBy({
      by: ["role", "sellerStatus"],
      _count: { _all: true },
    }),
    prisma.agent.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.listing.count({ where: { sellerId: { not: null } } }),
    prisma.listing.count({ where: { assignedAgentId: { not: null } } }),
    prisma.listing.findMany({
      take: 6,
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, status: true, createdAt: true },
    }),
    prisma.agent.findMany({
      take: 6,
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, createdAt: true, status: true },
    }),
    prisma.marketplaceUser.findMany({
      where: { role: "SELLER" },
      take: 6,
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, createdAt: true, sellerStatus: true },
    }),
    prisma.marketplaceUser.findMany({
      where: { role: { in: ["CUSTOMER", "SELLER"] } },
      take: 6,
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true, role: true },
    }),
    prisma.listing.findMany({
      where: { status: "SOLD" },
      take: 5,
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, updatedAt: true },
    }),
    prisma.listing.findMany({
      where: { status: "RENTED" },
      take: 5,
      orderBy: { updatedAt: "desc" },
      select: { id: true, title: true, updatedAt: true },
    }),
    prisma.listing.findMany({
      where: { status: "PENDING" },
      take: 5,
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, createdAt: true },
    }),
    prisma.marketplaceUser.findMany({
      where: { role: "SELLER", sellerStatus: "PENDING" },
      take: 5,
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, createdAt: true },
    }),
    prisma.agent.findMany({
      where: { status: "PENDING" },
      take: 5,
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, createdAt: true },
    }),
    prisma.listing.findMany({
      where: {
        createdAt: { gte: chartStartDate, lt: chartEndDate },
      },
      select: { createdAt: true },
    }),
    prisma.marketplaceUser.findMany({
      where: {
        role: "SELLER",
        createdAt: { gte: chartStartDate, lt: chartEndDate },
      },
      select: { createdAt: true },
    }),
    prisma.agent.findMany({
      where: {
        createdAt: { gte: chartStartDate, lt: chartEndDate },
      },
      select: { createdAt: true },
    }),
    prisma.payment.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: { status: "COMPLETED" },
      _sum: { amount: true },
    }),
    prisma.propertyTransaction.aggregate({
      where: { status: "COMPLETED" },
      _sum: { platformFee: true },
    }),
    prisma.agentCommission.aggregate({
      where: { status: "PENDING" },
      _sum: { amount: true },
    }),
    prisma.payment.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        amount: true,
        purpose: true,
        status: true,
        createdAt: true,
        payer: { select: { name: true } },
      },
    }),
    prisma.propertyTransaction.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.payment.findMany({
      where: {
        status: "COMPLETED",
        paidAt: { gte: chartStartDate, lt: chartEndDate },
      },
      select: { amount: true, paidAt: true },
    }),
  ]);

  const listingCount = (
    status: (typeof listingStatusCounts)[number]["status"],
  ) =>
    listingStatusCounts.find((entry) => entry.status === status)?._count._all ??
    0;
  const listingTypeCount = (
    type: (typeof listingTypeCounts)[number]["listingType"],
  ) =>
    listingTypeCounts.find((entry) => entry.listingType === type)?._count
      ._all ?? 0;
  const marketplaceCount = (
    role: (typeof marketplaceCounts)[number]["role"],
    sellerStatus?: (typeof marketplaceCounts)[number]["sellerStatus"],
  ) =>
    marketplaceCounts
      .filter(
        (entry) =>
          entry.role === role &&
          (sellerStatus === undefined || entry.sellerStatus === sellerStatus),
      )
      .reduce((total, entry) => total + entry._count._all, 0);
  const agentCount = (
    status: (typeof agentCounts)[number]["status"],
  ) =>
    agentCounts.find((entry) => entry.status === status)?._count._all ?? 0;
  const totalListings = listingStatusCounts.reduce(
    (total, entry) => total + entry._count._all,
    0,
  );
  const paymentCount = (
    status: (typeof paymentStatusCounts)[number]["status"],
  ) =>
    paymentStatusCounts.find((entry) => entry.status === status)?._count._all ??
    0;
  const transactionCount = (
    status: (typeof transactionStatusCounts)[number]["status"],
  ) =>
    transactionStatusCounts.find((entry) => entry.status === status)?._count
      ._all ?? 0;
  const transactionStatusSlices = [
    { label: "Completed", count: transactionCount("COMPLETED"), color: "#10b981" },
    { label: "Pending", count: transactionCount("PENDING"), color: "#f59e0b" },
    { label: "Failed", count: transactionCount("FAILED"), color: "#ef4444" },
    { label: "Cancelled", count: transactionCount("CANCELLED"), color: "#94a3b8" },
  ];
  const approvedListings = listingCount("APPROVED");
  const pendingListings = listingCount("PENDING");
  const rejectedListings = listingCount("REJECTED");
  const soldListings = listingCount("SOLD");
  const rentedListings = listingCount("RENTED");
  const expiredListings = listingCount("EXPIRED");
  const suspendedListings = listingCount("SUSPENDED");
  const sellerAccounts = marketplaceCount("SELLER");
  const pendingSellers = marketplaceCount("SELLER", "PENDING");
  const customerAccounts = marketplaceCount("CUSTOMER");
  const approvedAgents = agentCount("APPROVED");
  const pendingAgents = agentCount("PENDING");
  const saleListings = listingTypeCount("SALE");
  const rentListings = listingTypeCount("RENT");
  const pendingApprovals = pendingListings + pendingAgents + pendingSellers;
  const statValues = [
    totalListings,
    soldListings,
    rentedListings,
    sellerAccounts,
    approvedAgents,
    customerAccounts,
    pendingApprovals,
  ];
  const listingStatus: ListingStatusSlice[] = [
    { label: "Approved", count: approvedListings, color: "#80c813" },
    { label: "Pending", count: pendingListings, color: "#f2cb19" },
    { label: "Rejected", count: rejectedListings, color: "#ef4444" },
    { label: "Suspended", count: suspendedListings, color: "#8b5cf6" },
    { label: "Sold / rented", count: soldListings + rentedListings, color: "#1768ac" },
    { label: "Expired", count: expiredListings, color: "#94a3b8" },
  ];
  const categoryColors = ["#1768ac", "#80c813", "#f2cb19", "#f97316", "#94a3b8"];
  const categoryLabels = {
    HOUSE: "Houses",
    LAND: "Land",
    CAR: "Vehicles",
    OTHER: "Other",
  };
  const categorySlices: ListingStatusSlice[] = categoryCounts.map(
    (entry, index) => ({
      label: entry.category
        ? categoryLabels[entry.category]
        : "Not categorized",
      count: entry._count._all,
      color: categoryColors[index % categoryColors.length],
    }),
  );
  const saleRentBars: ActivityBar[] = [
    { label: "For sale", value: saleListings, color: "#1768ac" },
    { label: "For rent", value: rentListings, color: "#80c813" },
  ];
  const sellerAgentBars: ActivityBar[] = [
    {
      label: "Seller listings",
      value: sellerListingCount,
      color: "#80c813",
    },
    {
      label: "Agent-managed",
      value: agentManagedListingCount,
      color: "#1768ac",
    },
  ];
  const monthlyStarts = Array.from({ length: 6 }, (_, index) =>
    new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
    ),
  );
  const monthlyRevenueItems = monthlyStarts.map((monthStart) => {
    const monthEnd = new Date(
      Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1),
    );
    const amount = monthlyPayments
      .filter(
        (payment) =>
          payment.paidAt !== null &&
          payment.paidAt >= monthStart &&
          payment.paidAt < monthEnd,
      )
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    return {
      label: new Intl.DateTimeFormat("en", { month: "short" }).format(monthStart),
      value: amount,
      color: "#1768ac",
    };
  });
  const countCreatedInMonth = (
    records: { createdAt: Date }[],
    monthStart: Date,
  ) => {
    const monthEnd = new Date(
      Date.UTC(
        monthStart.getUTCFullYear(),
        monthStart.getUTCMonth() + 1,
        1,
      ),
    );
    return records.filter(
      (record) =>
        record.createdAt >= monthStart && record.createdAt < monthEnd,
    ).length;
  };
  const monthlyRecordItems = monthlyStarts.map((monthStart) => ({
    label: new Intl.DateTimeFormat("en-RW", {
      month: "short",
      timeZone: "UTC",
    }).format(monthStart),
    values: [
      countCreatedInMonth(monthlyListingDates, monthStart),
      countCreatedInMonth(monthlySellerDates, monthStart),
      countCreatedInMonth(monthlyAgentDates, monthStart),
    ],
  }));
  const monthlyRecordSeries = [
    { label: "Listings", color: "#075d91" },
    { label: "Sellers", color: "#16a7d1" },
    { label: "Agents", color: "#13b89a" },
  ];
  const recentRecords = [
    ...recentListings.map((record) => ({
      id: `listing-${record.id}`,
      name: record.title,
      kind: "Listing" as const,
      status: record.status,
      createdAt: record.createdAt,
      href: `/admin/listings/${record.id}`,
    })),
    ...recentSellers.map((record) => ({
      id: `seller-${record.id}`,
      name: record.name,
      kind: "Seller" as const,
      status: record.sellerStatus,
      createdAt: record.createdAt,
      href: `/admin/sellers/${record.id}`,
    })),
    ...recentAgents.map((record) => ({
      id: `agent-${record.id}`,
      name: record.name,
      kind: "Agent" as const,
      status: record.status,
      createdAt: record.createdAt,
      href: `/admin/agents/${record.id}`,
    })),
  ]
    .sort((first, second) => second.createdAt.getTime() - first.createdAt.getTime())
    .slice(0, 10);
  const recentActivities: RecentActivity[] = [
    ...recentListings.map((listing) => ({
      id: `listing-${listing.id}`,
      kind: "listing" as const,
      title: "New listing submitted",
      detail: listing.title,
      createdAt: listing.createdAt,
      tone: "bg-sky-100 text-sky-700",
    })),
    ...recentAgents.map((agent) => ({
      id: `agent-${agent.id}`,
      kind: "agent" as const,
      title:
        agent.status === "PENDING"
          ? "Agent application waiting for review"
          : agent.status === "SHORTLISTED"
            ? "Agent application shortlisted"
            : agent.status === "REJECTED"
              ? "Agent application not approved"
              : agent.status === "SUSPENDED"
                ? "Agent account suspended"
                : "Agent account approved",
      detail: "Agent registration",
      createdAt: agent.createdAt,
      tone: "bg-violet-100 text-violet-700",
    })),
    ...recentCustomers.map((customer) => ({
      id: `customer-${customer.id}`,
      kind: customer.role === "SELLER" ? ("seller" as const) : ("customer" as const),
      title:
        customer.role === "SELLER"
          ? "Seller application received"
          : "Customer account created",
      detail:
        customer.role === "SELLER"
          ? "Seller registration"
          : "Customer registration",
      createdAt: customer.createdAt,
      tone: "bg-emerald-100 text-emerald-700",
    })),
  ]
    .sort((first, second) => second.createdAt.getTime() - first.createdAt.getTime())
    .slice(0, 6);
  const reviewQueues = [
    {
      title: "Listing approvals",
      count: pendingListings,
      href: "/admin/listings?status=PENDING",
      items: pendingListingQueue.map((listing) => ({
        id: listing.id,
        label: listing.title,
        href: `/admin/listings/${listing.id}`,
      })),
    },
    {
      title: "Seller registrations",
      count: pendingSellers,
      href: "/admin/sellers?section=registration",
      items: pendingSellerQueue.map((seller) => ({
        id: seller.id,
        label: seller.name,
        href: `/admin/sellers/${seller.id}`,
      })),
    },
    {
      title: "Agent registrations",
      count: pendingAgents,
      href: "/admin/agents?section=registration",
      items: pendingAgentQueue.map((agent) => ({
        id: agent.id,
        label: agent.name,
        href: `/admin/agents/${agent.id}`,
      })),
    },
  ];

  return (
    <main className="min-h-screen bg-[#f7f9fc] text-slate-900">
      <div className="flex min-h-screen">
        <AdminSidebar active="overview" currentSubsection={section} />

        <section className="flex min-h-screen min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-7 lg:px-9">
            <div className="flex min-w-0 items-center gap-3">
              <AdminMobileMenu
                active="overview"
                currentSubsection={section}
                key={section}
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  ILS Admin Panel
                </p>
                <h1 className="mt-0.5 truncate text-lg font-bold tracking-tight text-[#092f57] sm:text-xl">
                  {overviewSectionLabels[section]}
                </h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
              <div className="hidden text-right sm:block">
                <p className="max-w-40 truncate text-sm font-semibold text-slate-800">
                  {admin.name}
                </p>
                <p className="text-xs text-slate-500">Super Admin</p>
              </div>
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full bg-[#e7f0f9] text-sm font-bold text-[#073b70]"
              >
                {admin.name.trim().slice(0, 1).toUpperCase()}
              </span>
              <LogoutButton />
            </div>
          </header>

          <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
            <div
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              id="summary-cards"
              hidden={section !== "overview"}
            >
              {statStyles.map((stat, index) => (
                <AdminStatCard
                  icon={stat.icon}
                  key={stat.label}
                  label={stat.label}
                  tone={stat.tone}
                  value={statValues[index]}
                />
              ))}
            </div>

            <div
              className="mt-6 grid gap-5 xl:grid-cols-2"
              id="overview-charts"
              hidden={section !== "overview" && section !== "charts"}
            >
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
                <div className="mb-6">
                  <h2 className="text-base font-bold text-slate-900">
                    Listings by category
                  </h2>
                </div>
                <AdminDonutChart centerLabel="listings" slices={categorySlices} />
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
                <div className="mb-5">
                  <h2 className="text-base font-bold text-slate-900">
                    Sale vs Rent
                  </h2>
                </div>
                <AdminBarChart items={saleRentBars} />
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
                <div className="mb-5">
                  <h2 className="text-base font-bold text-slate-900">
                    Seller vs Agent activity
                  </h2>
                </div>
                <AdminBarChart items={sellerAgentBars} />
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
                <div className="mb-5">
                  <h2 className="text-base font-bold text-slate-900">
                    Monthly registrations
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    New listings, sellers, and agents over the last six months
                  </p>
                </div>
                <AdminGroupedBarChart
                  items={monthlyRecordItems}
                  series={monthlyRecordSeries}
                />
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
                <div className="mb-6">
                  <h2 className="text-base font-bold text-slate-900">
                    Listing status
                  </h2>
                </div>
                <AdminDonutChart centerLabel="listings" slices={listingStatus} />
              </section>
            </div>
            <div
              className="mt-5 grid gap-5 xl:grid-cols-2"
              hidden={section !== "overview" && section !== "charts"}
            >
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-base font-bold text-slate-900">
                  Monthly completed payments
                </h2>
                <p className="mb-5 mt-1 text-xs text-slate-500">
                  Paid records from the last six months · RWF
                </p>
                <AdminBarChart items={monthlyRevenueItems} />
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="mb-5 text-base font-bold text-slate-900">
                  Transaction status
                </h2>
                <AdminDonutChart
                  centerLabel="transactions"
                  slices={transactionStatusSlices}
                />
              </section>
            </div>

            <section
              aria-labelledby="recent-records-title"
              className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,48,81,0.04)]"
              hidden={section !== "overview"}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2
                    className="text-base font-bold text-slate-900"
                    id="recent-records-title"
                  >
                    Recent records
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Latest listings, sellers, and agents
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  {recentRecords.length} records
                </span>
              </div>
              {recentRecords.length > 0 ? (
                <div className="overflow-x-auto rounded-b-xl">
                  <table className="admin-data-table w-full min-w-[640px] text-left">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-3 sm:px-6">Record</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="whitespace-nowrap px-4 py-3">Created</th>
                        <th className="px-5 py-3 text-right sm:px-6">View</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentRecords.map((record) => {
                        const statusTone =
                          record.status === "APPROVED" ||
                          record.status === "SOLD" ||
                          record.status === "RENTED"
                            ? "bg-emerald-50 text-emerald-700"
                            : record.status === "PENDING"
                              ? "bg-amber-50 text-amber-700"
                              : record.status === "REJECTED" ||
                                  record.status === "SUSPENDED"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-slate-100 text-slate-600";

                        return (
                          <tr className="hover:bg-slate-50/70" key={record.id}>
                            <td className="max-w-[280px] truncate px-5 py-3.5 text-sm font-semibold text-slate-800 sm:px-6">
                              {record.name}
                            </td>
                            <td className="px-4 py-3.5 text-sm text-slate-600">
                              {record.kind}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusTone}`}
                              >
                                {record.status
                                  ? record.status.toLowerCase()
                                  : "Not set"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-500">
                              {formatActivityDate(record.createdAt)}
                            </td>
                            <td className="px-5 py-3.5 text-right sm:px-6">
                              <span className="inline-flex">
                                <ViewRecordLink
                                  href={record.href}
                                  label={record.kind.toLowerCase()}
                                />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-5 py-10 text-center text-sm text-slate-500">
                  No records have been created yet.
                </p>
              )}
            </section>

            <div
              className="mt-6 grid gap-5"
              hidden={
                section !== "activity" &&
                section !== "attention" &&
                section !== "revenue"
              }
            >
              <section
                aria-labelledby="recent-activity-title"
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6"
                id="recent-activities"
                hidden={section !== "activity"}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      className="text-base font-bold text-slate-900"
                      id="recent-activity-title"
                    >
                      Recent activity
                    </h2>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                    {recentActivities.length} recent
                  </span>
                </div>
                {recentActivities.length > 0 ? (
                  <ul className="mt-5 divide-y divide-slate-100">
                    {recentActivities.map((activity) => (
                      <li
                        className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                        key={activity.id}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${activity.tone}`}
                        >
                          {activity.kind === "listing"
                            ? "L"
                            : activity.kind === "agent"
                              ? "A"
                              : activity.kind === "seller"
                                ? "S"
                                : "C"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800">
                            {activity.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-slate-500">
                            {activity.detail}
                          </span>
                        </span>
                        <time
                          className="shrink-0 text-right text-[11px] text-slate-500"
                          dateTime={activity.createdAt.toISOString()}
                        >
                          {formatActivityDate(activity.createdAt)}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-5 rounded-xl border border-dashed border-slate-200 px-4 py-9 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      No recent activity
                    </p>
                  </div>
                )}
                <div className="mt-5 grid gap-4 xl:grid-cols-2">
                  <RecentListingsCard
                    href="/admin/listings?status=SOLD"
                    items={recentSoldListings}
                    title="Recently sold"
                  />
                  <RecentListingsCard
                    href="/admin/listings?status=RENTED"
                    items={recentRentedListings}
                    title="Recently rented"
                  />
                </div>
                <div className="mt-4">
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Recent payments
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {paymentCount("PENDING")} pending · RWF{" "}
                          {Number(completedPaymentTotals._sum.amount ?? 0).toLocaleString("en-RW")} completed
                        </p>
                      </div>
                      <Link
                        className="text-xs font-semibold text-[#1768ac] hover:underline"
                        href="/admin/payments"
                      >
                        All payments
                      </Link>
                    </div>
                    {recentPayments.length ? (
                      <div className="overflow-x-auto">
                        <table className="admin-data-table w-full min-w-[560px] text-left">
                          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-5 py-3">Amount</th>
                              <th className="px-4 py-3">Payer</th>
                              <th className="px-4 py-3">Purpose</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-5 py-3 text-right">View</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {recentPayments.map((payment) => (
                              <tr key={payment.id}>
                                <td className="px-5 py-3 text-sm font-semibold text-slate-800">
                                  RWF {Number(payment.amount).toLocaleString("en-RW")}
                                </td>
                                <td className="px-4 py-3 text-sm text-slate-600">
                                  {payment.payer?.name ?? "Not linked"}
                                </td>
                                <td className="px-4 py-3 text-sm text-slate-600">
                                  {payment.purpose.replaceAll("_", " ")}
                                </td>
                                <td className="px-4 py-3 text-sm text-slate-600">
                                  {payment.status.replaceAll("_", " ")}
                                </td>
                                <td className="px-5 py-3 text-right">
                                  <ViewRecordLink
                                    href={`/admin/payments/${encodeURIComponent(payment.id)}`}
                                    label="payments"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="px-5 py-8 text-center text-sm text-slate-500">
                        No payment records yet.
                      </p>
                    )}
                  </section>
                </div>
              </section>

              <div className="grid gap-5" hidden={section === "activity"}>
                <section
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6"
                  id="needs-attention"
                  hidden={section !== "attention"}
                >
                  <OverviewSectionHeading
                    count={pendingApprovals}
                    title="Needs Attention"
                  />
                  <div className="grid gap-4 lg:grid-cols-3">
                    {reviewQueues.map((queue) => (
                      <ReviewQueueCard key={queue.title} {...queue} />
                    ))}
                  </div>
                </section>

                <section
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6"
                  id="revenue-tracking"
                  hidden={section !== "revenue"}
                >
                  <OverviewSectionHeading
                    title="Payments & Revenue"
                  />
                  <div className="grid gap-4 sm:grid-cols-3">
                    <AdminStatCard
                      icon="home"
                      label="Completed payments"
                      tone="green"
                      value={`RWF ${Number(completedPaymentTotals._sum.amount ?? 0).toLocaleString("en-RW")}`}
                    />
                    <AdminStatCard
                      icon="home"
                      label="Platform fees on completed transactions"
                      tone="blue"
                      value={`RWF ${Number(completedPlatformFees._sum.platformFee ?? 0).toLocaleString("en-RW")}`}
                    />
                    <AdminStatCard
                      icon="home"
                      label="Unpaid agent commissions"
                      tone="yellow"
                      value={`RWF ${Number(agentCommissionTotals._sum.amount ?? 0).toLocaleString("en-RW")}`}
                    />
                  </div>
                  <div className="mt-5">
                    <AdminBarChart items={monthlyRevenueItems} />
                  </div>
                </section>
              </div>
            </div>
          </div>

          <footer className="bg-[#092f57] px-5 py-3.5 text-center text-xs text-blue-100/80">
            ILS Rwanda House Land · Super Admin
          </footer>
        </section>
      </div>
    </main>
  );
}

function OverviewFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f9fc] px-4 text-sm text-slate-500">
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        Loading dashboard…
      </div>
    </main>
  );
}

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  return (
    <Suspense fallback={<OverviewFallback />}>
      <AdminOverview searchParams={searchParams} />
    </Suspense>
  );
}
