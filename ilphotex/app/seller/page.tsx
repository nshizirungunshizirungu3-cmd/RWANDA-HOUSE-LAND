import Link from "next/link";
import AdminStatCard from "@/app/admin/admin-stat-card";
import {
  AdminBarChart,
  AdminDonutChart,
} from "@/app/admin/admin-charts";
import { requireApprovedSeller } from "@/lib/seller-dashboard-auth";
import { getPrisma } from "@/lib/prisma";
import SellerShell from "./seller-shell";

const colors = {
  blue: "#1768ac",
  green: "#16a36a",
  yellow: "#e5a900",
  red: "#dc4b4b",
  violet: "#7c5ce7",
  slate: "#94a3b8",
};

function activityDate(date: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(date);
}

export default async function SellerOverviewPage() {
  const seller = await requireApprovedSeller();

  const prisma = getPrisma();
  const monthRanges = Array.from({ length: 6 }, (_, index) => {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
    return {
      start,
      end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)),
      label: new Intl.DateTimeFormat("en-RW", { month: "short", timeZone: "Africa/Kigali" }).format(start),
    };
  });
  const [
    productCount,
    statusGroups,
    listingTypeGroups,
    categoryGroups,
    feeGroups,
    paidFees,
    totalViews,
    inquiryCount,
    activeAssignment,
    recentListings,
    recentStatusChanges,
    recentPayments,
    recentInquiries,
    monthlyProducts,
    topViewedListings,
  ] = await Promise.all([
    prisma.listing.count({ where: { sellerId: seller.id } }),
    prisma.listing.groupBy({
      by: ["status"],
      where: { sellerId: seller.id },
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["listingType"],
      where: { sellerId: seller.id, listingType: { not: null } },
      _count: { _all: true },
    }),
    prisma.listing.groupBy({
      by: ["category"],
      where: { sellerId: seller.id, category: { not: null } },
      _count: { _all: true },
    }),
    prisma.payment.groupBy({
      by: ["status"],
      where: {
        payerId: seller.id,
        purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      where: {
        payerId: seller.id,
        purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
        status: "COMPLETED",
      },
      _sum: { amount: true },
    }),
    prisma.listing.aggregate({
      where: { sellerId: seller.id },
      _sum: { viewCount: true },
    }),
    prisma.customerInquiry.count({
      where: { listing: { is: { sellerId: seller.id } } },
    }),
    prisma.sellerAgentAssignment.findFirst({
      where: { sellerId: seller.id, status: "ACTIVE" },
      orderBy: { assignedAt: "desc" },
      select: {
        id: true,
        assignedAt: true,
        agent: { select: { name: true, email: true, phone: true, profilePhotoUrl: true } },
      },
    }),
    prisma.listing.findMany({
      where: { sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, publicId: true, title: true, status: true, createdAt: true },
    }),
    prisma.listingStatusHistory.findMany({
      where: { listing: { is: { sellerId: seller.id } } },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        toStatus: true,
        reason: true,
        createdAt: true,
        listing: { select: { id: true, publicId: true, title: true } },
      },
    }),
    prisma.payment.findMany({
      where: { payerId: seller.id },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, publicId: true, amount: true, status: true, createdAt: true },
    }),
    prisma.customerInquiry.findMany({
      where: { listing: { is: { sellerId: seller.id } } },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        publicId: true,
        status: true,
        createdAt: true,
        listing: { select: { id: true, publicId: true, title: true } },
      },
    }),
    Promise.all(
      monthRanges.map(async ({ start, end, label }) => ({
        label,
        value: await prisma.listing.count({
          where: { sellerId: seller.id, createdAt: { gte: start, lt: end } },
        }),
        color: colors.blue,
      })),
    ),
    prisma.listing.findMany({
      where: { sellerId: seller.id },
      orderBy: { viewCount: "desc" },
      take: 6,
      select: { title: true, viewCount: true },
    }),
  ]);
  const counts = new Map(statusGroups.map((item) => [item.status, item._count._all]));
  const saleRentCounts = new Map(listingTypeGroups.map((item) => [item.listingType, item._count._all]));
  const fees = new Map(feeGroups.map((item) => [item.status, item]));
  const totalFees = Number(paidFees._sum.amount ?? 0);

  const activity = [
    ...recentListings.map((item) => ({
      id: `listing-${item.id}`,
      label: "Product submitted",
      detail: item.title,
      date: item.createdAt,
      href: `/seller/records/listing/${encodeURIComponent(item.publicId)}`,
      color: colors.blue,
    })),
    ...recentStatusChanges.map((item) => ({
      id: `status-${item.id}`,
      label: `Product ${item.toStatus.toLowerCase()}`,
      detail: item.reason || item.listing.title,
      date: item.createdAt,
      href: `/seller/records/listing/${encodeURIComponent(item.listing.publicId)}`,
      color: item.toStatus === "APPROVED" ? colors.green : item.toStatus === "REJECTED" ? colors.red : colors.yellow,
    })),
    ...recentPayments.map((item) => ({
      id: `payment-${item.id}`,
      label: `Payment ${item.status.toLowerCase()}`,
      detail: `RWF ${Number(item.amount).toLocaleString("en-RW")}`,
      date: item.createdAt,
      href: `/seller/records/payment/${encodeURIComponent(item.publicId)}`,
      color: item.status === "COMPLETED" ? colors.green : colors.yellow,
    })),
    ...recentInquiries.map((item) => ({
      id: `inquiry-${item.id}`,
      label: "Customer inquiry",
      detail: item.listing?.title ?? "Product inquiry",
      date: item.createdAt,
      href: "/seller/messages?section=inquiries",
      color: colors.violet,
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 8);

  return (
    <SellerShell active="overview" currentSubsection="overview" sellerName={seller.name} title="Dashboard Overview">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#1768ac]">Welcome back, {seller.name}</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#092f57]">Your products at a glance</h2>
          <p className="mt-1 text-sm text-slate-500">Track approvals, inquiries, and listing fees from one place.</p>
        </div>
        <Link className="inline-flex min-h-10 items-center rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0b4d8c]" href="/seller/products?section=add">
          Add a product
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard icon="home" label="Total products" tone="blue" value={productCount} />
        <AdminStatCard icon="check" label="Available" tone="green" value={counts.get("APPROVED") ?? 0} />
        <AdminStatCard icon="clock" label="Pending approval" tone="yellow" value={counts.get("PENDING") ?? 0} />
        <AdminStatCard icon="check" label="Sold / rented" tone="violet" value={(counts.get("SOLD") ?? 0) + (counts.get("RENTED") ?? 0)} />
        <AdminStatCard icon="home" label="Rejected products" tone="yellow" value={counts.get("REJECTED") ?? 0} />
        <AdminStatCard icon="users" label="Customer inquiries" tone="violet" value={inquiryCount} />
        <AdminStatCard icon="home" label="Total views" tone="blue" value={totalViews._sum.viewCount ?? 0} />
        <AdminStatCard icon="home" label="Listing fees paid" tone="green" value={`RWF ${totalFees.toLocaleString("en-RW")}`} />
        <AdminStatCard icon="clock" label="Payments awaiting review" tone="yellow" value={fees.get("PENDING")?._count._all ?? 0} />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-5 text-base font-bold text-slate-900">Product status</h2>
          <AdminDonutChart
            centerLabel="products"
            slices={[
              { label: "Available", count: counts.get("APPROVED") ?? 0, color: colors.green },
              { label: "Pending", count: counts.get("PENDING") ?? 0, color: colors.yellow },
              { label: "Rejected", count: counts.get("REJECTED") ?? 0, color: colors.red },
              { label: "Sold", count: counts.get("SOLD") ?? 0, color: colors.blue },
              { label: "Rented", count: counts.get("RENTED") ?? 0, color: colors.violet },
              { label: "Suspended", count: counts.get("SUSPENDED") ?? 0, color: colors.slate },
            ]}
          />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-5 text-base font-bold text-slate-900">Sale vs rent</h2>
          <AdminBarChart items={[
            { label: "For sale", value: saleRentCounts.get("SALE") ?? 0, color: colors.blue },
            { label: "For rent", value: saleRentCounts.get("RENT") ?? 0, color: colors.green },
          ]} />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-2 text-base font-bold text-slate-900">Monthly products</h2>
          <p className="mb-5 text-xs text-slate-500">New listings submitted over the last six months.</p>
          <AdminBarChart items={monthlyProducts} />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-5 text-base font-bold text-slate-900">Products by category</h2>
          <AdminDonutChart
            centerLabel="products"
            slices={categoryGroups.map((item) => ({
              label: item.category ?? "Other",
              count: item._count._all,
              color: item.category === "HOUSE" ? colors.blue : item.category === "LAND" ? colors.green : item.category === "CAR" ? colors.violet : colors.yellow,
            }))}
          />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
          <h2 className="mb-2 text-base font-bold text-slate-900">Product views</h2>
          <p className="mb-5 text-xs text-slate-500">Public listing page visits recorded for your most-viewed products.</p>
          <AdminBarChart items={topViewedListings.length
            ? topViewedListings.map((item, index) => ({ label: item.title.slice(0, 24), value: item.viewCount, color: [colors.blue, colors.green, colors.violet, colors.yellow, colors.red, colors.slate][index] }))
            : [{ label: "No recorded views", value: 0, color: colors.blue }]} />
        </section>
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">Recent products</h2>
            <Link className="text-xs font-semibold text-[#1768ac] hover:underline" href="/seller/products?section=all">View all</Link>
          </div>
          {recentListings.length ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {recentListings.map((item) => (
                <li className="flex items-center justify-between gap-3 py-3" key={item.id}>
                  <div className="min-w-0">
                    <Link className="block truncate text-sm font-semibold text-slate-800 hover:text-[#1768ac]" href={`/seller/records/listing/${encodeURIComponent(item.publicId)}`}>{item.title}</Link>
                    <span className="font-mono text-[10px] text-slate-400">{item.publicId}</span>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : item.status === "REJECTED" ? "bg-red-50 text-red-700" : item.status === "PENDING" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{item.status.replaceAll("_", " ")}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 rounded-lg bg-slate-50 px-3 py-5 text-sm text-slate-500">No products yet. Add your first product to get started.</p>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">Assigned Agent</h2>
            <Link className="text-xs font-semibold text-[#1768ac] hover:underline" href="/seller/agent">View details</Link>
          </div>
          {activeAssignment ? (
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-800">{activeAssignment.agent.name}</p>
              <p className="mt-1 break-all text-sm text-slate-500">{activeAssignment.agent.email || activeAssignment.agent.phone || "Contact information unavailable"}</p>
              <p className="mt-2 text-xs text-slate-500">Assigned {activityDate(activeAssignment.assignedAt)}</p>
              <Link className="mt-4 inline-flex rounded-lg border border-[#1768ac] px-3 py-2 text-xs font-semibold text-[#1768ac] hover:bg-blue-50" href="/seller/agent?section=messages">Message your Agent</Link>
            </div>
          ) : <p className="mt-4 rounded-lg bg-slate-50 px-3 py-5 text-sm text-slate-500">No Agent is assigned yet. ILS will show your Agent here when assigned.</p>}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Recent activity</h2>
        {activity.length ? (
          <ol className="mt-4 divide-y divide-slate-100">
            {activity.map((item) => (
              <li className="flex items-start gap-3 py-3" key={item.id}>
                <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <div className="min-w-0 flex-1">
                  <Link className="text-sm font-semibold text-slate-800 hover:text-[#1768ac]" href={item.href}>{item.label}</Link>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{item.detail}</p>
                </div>
                <time className="shrink-0 text-[11px] text-slate-400" dateTime={item.date.toISOString()}>{activityDate(item.date)}</time>
              </li>
            ))}
          </ol>
        ) : <p className="mt-3 text-sm text-slate-500">Activity will appear here as you use your Seller account.</p>}
      </section>
    </SellerShell>
  );
}
