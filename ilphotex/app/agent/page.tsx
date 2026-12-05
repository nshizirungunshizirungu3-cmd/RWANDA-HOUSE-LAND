import Link from "next/link";
import AdminStatCard from "@/app/admin/admin-stat-card";
import { AdminBarChart, AdminDonutChart } from "@/app/admin/admin-charts";
import AgentShell from "./agent-shell";
import { requireApprovedAgent } from "@/lib/agent-dashboard-auth";
import { getPrisma } from "@/lib/prisma";

const currencyFormatter = new Intl.NumberFormat("en-RW", {
  maximumFractionDigits: 0,
});
const dateFormatter = new Intl.DateTimeFormat("en-RW", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Kigali",
});

type Activity = {
  id: string;
  title: string;
  detail: string;
  createdAt: Date;
  href: string;
};

async function AgentDashboard() {
  const agent = await requireApprovedAgent();
  const prisma = getPrisma();
  const activeSellerAssignments = await prisma.sellerAgentAssignment.findMany({
    where: { agentId: agent.id, status: "ACTIVE" },
    select: { sellerId: true },
  });
  const agentListingsWhere = {
    OR: [
      { assignedAgentId: agent.id },
      { sellerId: { in: activeSellerAssignments.map((item) => item.sellerId) } },
    ],
  };
  const agentInquiriesWhere = { assignedAgentId: agent.id };
  const agentTransactionsWhere = { agentId: agent.id };
  const [
    activeSellers,
    myListings,
    forSale,
    forRent,
    pendingListings,
    approvedListings,
    inquiryCount,
    activeInquiries,
    completedDeals,
    earnedCommission,
    listingCategories,
    saleCount,
    rentCount,
    inquiryStatusGroups,
    assignmentEvents,
    listingEvents,
    inquiryEvents,
    transactionEvents,
    commissionEvents,
    listingReviewEvents,
    followUpEvents,
  ] = await Promise.all([
    prisma.sellerAgentAssignment.count({
      where: { agentId: agent.id, status: "ACTIVE" },
    }),
    prisma.listing.count({ where: agentListingsWhere }),
    prisma.listing.count({
      where: { ...agentListingsWhere, listingType: "SALE" },
    }),
    prisma.listing.count({
      where: { ...agentListingsWhere, listingType: "RENT" },
    }),
    prisma.listing.count({
      where: { ...agentListingsWhere, status: "PENDING" },
    }),
    prisma.listing.count({
      where: { ...agentListingsWhere, status: "APPROVED" },
    }),
    prisma.customerInquiry.count({ where: agentInquiriesWhere }),
    prisma.customerInquiry.count({
      where: { ...agentInquiriesWhere, status: { in: ["OPEN", "ASSIGNED"] } },
    }),
    prisma.propertyTransaction.count({
      where: { ...agentTransactionsWhere, status: "COMPLETED" },
    }),
    prisma.agentCommission.aggregate({
      where: { agentId: agent.id, status: { in: ["APPROVED", "PAID"] } },
      _sum: { amount: true },
    }),
    prisma.listing.groupBy({
      by: ["category"],
      where: agentListingsWhere,
      _count: { _all: true },
    }),
    prisma.listing.count({
      where: { ...agentListingsWhere, listingType: "SALE" },
    }),
    prisma.listing.count({
      where: { ...agentListingsWhere, listingType: "RENT" },
    }),
    prisma.customerInquiry.groupBy({
      by: ["status"],
      where: agentInquiriesWhere,
      _count: { _all: true },
    }),
    prisma.sellerAgentAssignment.findMany({
      where: { agentId: agent.id, status: "ACTIVE" },
      orderBy: { assignedAt: "desc" },
      take: 4,
      select: {
        id: true,
        assignedAt: true,
        seller: { select: { name: true } },
      },
    }),
    prisma.listing.findMany({
      where: agentListingsWhere,
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, title: true, createdAt: true },
    }),
    prisma.customerInquiry.findMany({
      where: agentInquiriesWhere,
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        guestName: true,
        createdAt: true,
        customer: { select: { name: true } },
        listing: { select: { title: true } },
      },
    }),
    prisma.propertyTransaction.findMany({
      where: agentTransactionsWhere,
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: { id: true, status: true, updatedAt: true },
    }),
    prisma.agentCommission.findMany({
      where: { agentId: agent.id },
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: { id: true, status: true, updatedAt: true },
    }),
    prisma.listingStatusHistory.findMany({
      where: {
        toStatus: { in: ["APPROVED", "REJECTED"] },
        listing: { is: agentListingsWhere },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        toStatus: true,
        createdAt: true,
        listing: { select: { id: true, title: true } },
      },
    }),
    prisma.agentFollowUp.findMany({
      where: { agentId: agent.id, completedAt: null },
      orderBy: { dueAt: "asc" },
      take: 4,
      select: {
        id: true,
        dueAt: true,
        createdAt: true,
        note: true,
        sellerAssignment: { select: { seller: { select: { name: true } } } },
        customerInquiry: {
          select: {
            guestName: true,
            customer: { select: { name: true } },
            listing: { select: { title: true } },
          },
        },
      },
    }),
  ]);

  const now = new Date();
  const monthRanges = Array.from({ length: 6 }, (_, index) => {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
    );
    return {
      start,
      end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)),
      label: new Intl.DateTimeFormat("en-RW", {
        month: "short",
        timeZone: "Africa/Kigali",
      }).format(start),
    };
  });
  const [monthlyActivity, monthlyCommissions] = await Promise.all([
    Promise.all(
      monthRanges.map(async ({ start, end, label }) => {
        const [listings, inquiries] = await Promise.all([
          prisma.listing.count({
            where: {
              ...agentListingsWhere,
              createdAt: { gte: start, lt: end },
            },
          }),
          prisma.customerInquiry.count({
            where: {
              ...agentInquiriesWhere,
              createdAt: { gte: start, lt: end },
            },
          }),
        ]);
        return { label, value: listings + inquiries };
      }),
    ),
    Promise.all(
      monthRanges.map(async ({ start, end, label }) => {
        const result = await prisma.agentCommission.aggregate({
          where: {
            agentId: agent.id,
            status: { in: ["APPROVED", "PAID"] },
            updatedAt: { gte: start, lt: end },
          },
          _sum: { amount: true },
        });
        return { label, value: Number(result._sum.amount ?? 0), color: "#10b981" };
      }),
    ),
  ]);

  const activity: Activity[] = [
    ...assignmentEvents.map((item) => ({
      id: `seller-${item.id}`,
      title: "Seller assigned",
      detail: item.seller.name,
      createdAt: item.assignedAt,
      href: `/agent/sellers/${encodeURIComponent(item.id)}`,
    })),
    ...listingEvents.map((item) => ({
      id: `listing-${item.id}`,
      title: "Listing submitted",
      detail: item.title,
      createdAt: item.createdAt,
      href: `/agent/listings/${encodeURIComponent(item.id)}`,
    })),
    ...listingReviewEvents.map((item) => ({
      id: `listing-review-${item.id}`,
      title: `Listing ${item.toStatus.toLowerCase()}`,
      detail: item.listing.title,
      createdAt: item.createdAt,
      href: `/agent/listings/${encodeURIComponent(item.listing.id)}`,
    })),
    ...inquiryEvents.map((item) => ({
      id: `inquiry-${item.id}`,
      title: "Customer inquiry received",
      detail: `${item.customer?.name ?? item.guestName ?? "Customer"}${item.listing?.title ? ` · ${item.listing.title}` : ""}`,
      createdAt: item.createdAt,
      href: `/agent/customers/${encodeURIComponent(item.id)}`,
    })),
    ...transactionEvents.map((item) => ({
      id: `transaction-${item.id}`,
      title: `Deal ${item.status.toLowerCase()}`,
      detail: "Transaction status update",
      createdAt: item.updatedAt,
      href: `/agent/deals/${encodeURIComponent(item.id)}`,
    })),
    ...commissionEvents.map((item) => ({
      id: `commission-${item.id}`,
      title: `Commission ${item.status.toLowerCase()}`,
      detail: "Commission status update",
      createdAt: item.updatedAt,
      href: `/agent/balance/${encodeURIComponent(item.id)}`,
    })),
    ...followUpEvents.map((item) => ({
      id: `follow-up-${item.id}`,
      title: item.dueAt < new Date() ? "Overdue follow-up" : "Upcoming follow-up",
      detail:
        [
          item.customerInquiry?.listing?.title,
          item.customerInquiry?.customer?.name ??
            item.customerInquiry?.guestName ??
            item.sellerAssignment?.seller.name,
          item.note,
        ]
          .filter(Boolean)
          .join(" · ") || "Assigned follow-up",
      createdAt: item.createdAt,
      href: `/agent/follow-ups/${encodeURIComponent(item.id)}`,
    })),
  ]
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .slice(0, 8);

  const categoryLabels: Record<string, string> = {
    HOUSE: "Houses",
    LAND: "Land",
    CAR: "Cars",
    OTHER: "Other",
  };
  const categoryColors = ["#1768ac", "#10b981", "#f59e0b", "#8b5cf6", "#64748b"];
  const categorySlices = listingCategories.map((group, index) => ({
    label: group.category ? categoryLabels[group.category] ?? group.category : "Uncategorized",
    count: group._count._all,
    color: categoryColors[index % categoryColors.length],
  }));
  const inquiryStatusLabels: Record<string, string> = {
    OPEN: "New",
    ASSIGNED: "In progress",
    CLOSED: "Closed",
  };
  const inquiryStatusColors: Record<string, string> = {
    OPEN: "#f59e0b",
    ASSIGNED: "#1768ac",
    CLOSED: "#10b981",
  };
  const inquiryStatusSlices = inquiryStatusGroups.map((group) => ({
    label: inquiryStatusLabels[group.status] ?? group.status,
    count: group._count._all,
    color: inquiryStatusColors[group.status] ?? "#64748b",
  }));

  const cards = [
    { label: "My Sellers", value: activeSellers, tone: "blue" as const, icon: "users" as const },
    { label: "My Listings", value: myListings, tone: "blue" as const, icon: "home" as const },
    { label: "For Sale", value: forSale, tone: "green" as const, icon: "home" as const },
    { label: "For Rent", value: forRent, tone: "violet" as const, icon: "home" as const },
    { label: "Pending Approval", value: pendingListings, tone: "yellow" as const, icon: "clock" as const },
    { label: "Approved Listings", value: approvedListings, tone: "green" as const, icon: "check" as const },
    { label: "My Customers", value: inquiryCount, tone: "blue" as const, icon: "users" as const },
    { label: "Active Inquiries", value: activeInquiries, tone: "yellow" as const, icon: "clock" as const },
    { label: "Completed Deals", value: completedDeals, tone: "green" as const, icon: "check" as const },
    {
      label: "My Commission",
      value: `RWF ${currencyFormatter.format(Number(earnedCommission._sum.amount ?? 0))}`,
      tone: "violet" as const,
      icon: "agent" as const,
    },
  ];

  return (
    <AgentShell
      active="overview"
      agentName={agent.name}
      currentSubsection="dashboard"
      title="Dashboard"
    >
      <div className="mb-5">
        <p className="text-sm font-semibold text-[#1768ac]">Active Agent account</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">
          Welcome, {agent.name}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Here is your current work summary and recent activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <AdminStatCard
            icon={card.icon}
            key={card.label}
            label={card.label}
            tone={card.tone}
            value={card.value}
          />
        ))}
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Listings by category</h2>
          <p className="mt-1 text-xs text-slate-500">Your currently assigned listings.</p>
          <div className="mt-5">
            <AdminDonutChart centerLabel="listings" slices={categorySlices} />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Sale vs rent</h2>
          <p className="mt-1 text-xs text-slate-500">Listing types under your care.</p>
          <div className="mt-5">
            <AdminDonutChart
              centerLabel="listings"
              slices={[
                { label: "For sale", count: saleCount, color: "#1768ac" },
                { label: "For rent", count: rentCount, color: "#f59e0b" },
              ]}
            />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Customer inquiry pipeline</h2>
          <p className="mt-1 text-xs text-slate-500">Current status of inquiries assigned to you.</p>
          <div className="mt-5">
            <AdminDonutChart centerLabel="inquiries" slices={inquiryStatusSlices} />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">Monthly performance</h2>
          <p className="mt-1 text-xs text-slate-500">Listings and inquiries recorded over the last six months.</p>
          <div className="mt-5">
            <AdminBarChart
              items={monthlyActivity.map((item, index) => ({
                ...item,
                color: categoryColors[index % categoryColors.length],
              }))}
            />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Commission history</h2>
          <p className="mt-1 text-xs text-slate-500">Approved and paid commission totals by month.</p>
          <div className="mt-5">
            <AdminBarChart items={monthlyCommissions} />
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent activities</h2>
            <p className="mt-1 text-xs text-slate-500">Updates from your assigned work.</p>
          </div>
          <Link
            className="text-sm font-semibold text-[#1768ac] hover:underline"
            href="/agent/notifications"
          >
            View notifications
          </Link>
        </div>
        {activity.length ? (
          <ol className="mt-4 divide-y divide-slate-100">
            {activity.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                key={item.id}
              >
                <Link
                  className="min-w-0 flex-1"
                  href={item.href}
                >
                  <span className="block text-sm font-semibold text-slate-800 hover:text-[#1768ac]">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {item.detail}
                  </span>
                </Link>
                <time className="text-xs text-slate-500">
                  {dateFormatter.format(item.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No activity has been recorded for your account yet.
          </p>
        )}
      </section>
    </AgentShell>
  );
}

export default AgentDashboard;
