import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminStatCard from "@/app/admin/admin-stat-card";
import { AdminDonutChart, AdminBarChart } from "@/app/admin/admin-charts";
import { getPrisma } from "@/lib/prisma";
import { requireApprovedSeller } from "@/lib/seller-dashboard-auth";
import SellerListingForm from "../seller-listing-form";
import SellerModuleContent from "../seller-module-content";
import {
  SellerDataTable,
  SellerPagination,
  SellerSearchForm,
  SellerSectionHeading,
} from "../seller-ui";
import SellerShell from "../seller-shell";
import {
  sellerDefaultSections,
  sellerSections,
  sellerSubNavigation,
  type SellerSection,
} from "../seller-navigation";

type Props = {
  params: Promise<{ module: string }>;
  searchParams: Promise<{ section?: string; q?: string; page?: string; connectAgent?: string }>;
};

const productTitles: Record<string, string> = {
  overview: "Product Overview",
  all: "All Products",
  add: "Add Product",
  pending: "Pending Approval",
  approved: "Approved Products",
  rejected: "Rejected Products",
  sold: "Sold Products",
  rented: "Rented Products",
  suspended: "Suspended Products",
};

const statusBySection: Record<string, string> = {
  pending: "PENDING",
  approved: "APPROVED",
  rejected: "REJECTED",
  sold: "SOLD",
  rented: "RENTED",
  suspended: "SUSPENDED",
};

function formattedDate(date: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(date);
}

async function ProductsPage({
  seller,
  section,
  query,
  page,
}: {
  seller: Awaited<ReturnType<typeof requireApprovedSeller>>;
  section: string;
  query: string;
  page: number;
}) {
  const prisma = getPrisma();
  const status = statusBySection[section];
  const where = {
    sellerId: seller.id,
    ...(status ? { status: status as "PENDING" | "APPROVED" | "REJECTED" | "SOLD" | "RENTED" | "SUSPENDED" } : {}),
    ...(query ? { title: { contains: query, mode: "insensitive" as const } } : {}),
  };
  const pageSize = 10;
  const [
    total,
    statusGroups,
    listingTypeGroups,
    listings,
    fees,
  ] = await Promise.all([
    prisma.listing.count({ where }),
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
    prisma.listing.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
      select: {
        id: true,
        publicId: true,
        title: true,
        category: true,
        listingType: true,
        rentalPeriod: true,
        availableFrom: true,
        availableUntil: true,
        price: true,
        location: true,
        status: true,
        viewCount: true,
        createdAt: true,
        _count: { select: { customerInquiries: true, media: true } },
      },
    }),
    prisma.systemSetting.findMany({
      where: { key: { in: ["listing_sale_fee_rwf", "listing_rental_fee_rwf"] } },
      select: { key: true, value: true },
    }),
  ]);
  const hasNext = listings.length > pageSize;
  const visibleListings = listings.slice(0, pageSize);
  const groupedCounts = new Map(statusGroups.map((item) => [item.status, item._count._all]));
  const feeMap = new Map(fees.map(({ key, value }) => [key, value]));
  let totalViews = 0;
  let listingFeesPaid = 0;
  let monthlyProducts: { label: string; value: number; color: string }[] = [];
  let topViewedProducts: { title: string; viewCount: number }[] = [];
  if (section === "overview") {
    const now = new Date();
    const monthRanges = Array.from({ length: 6 }, (_, index) => {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
      return {
        start,
        end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)),
        label: new Intl.DateTimeFormat("en-RW", { month: "short", timeZone: "Africa/Kigali" }).format(start),
      };
    });
    const [views, paidFees, monthlyCounts, mostViewed] = await Promise.all([
      prisma.listing.aggregate({
        where: { sellerId: seller.id },
        _sum: { viewCount: true },
      }),
      prisma.payment.aggregate({
        where: {
          payerId: seller.id,
          purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
          status: "COMPLETED",
        },
        _sum: { amount: true },
      }),
      Promise.all(monthRanges.map(async ({ start, end, label }) => ({
        label,
        value: await prisma.listing.count({
          where: { sellerId: seller.id, createdAt: { gte: start, lt: end } },
        }),
        color: "#1768ac",
      }))),
      prisma.listing.findMany({
        where: { sellerId: seller.id },
        orderBy: { viewCount: "desc" },
        take: 6,
        select: { title: true, viewCount: true },
      }),
    ]);
    totalViews = views._sum.viewCount ?? 0;
    listingFeesPaid = Number(paidFees._sum.amount ?? 0);
    monthlyProducts = monthlyCounts;
    topViewedProducts = mostViewed;
  }
  const rows = visibleListings.map((item) => ({
    key: item.id,
    recordId: item.publicId,
    name: item.title,
    href: `/seller/records/listing/${encodeURIComponent(item.publicId)}`,
    ...(item.status === "PENDING" || item.status === "REJECTED"
      ? { editHref: `/seller/products/${encodeURIComponent(item.publicId)}/edit` }
      : {}),
    ...(item.status === "PENDING" ? { deleteListingId: item.publicId } : {}),
    values: [
      item.category?.replaceAll("_", " ") ?? "Other",
      item.listingType === "SALE" ? "For sale" : item.listingType === "RENT" ? `For rent · ${item.rentalPeriod === "DAY" ? "daily" : item.rentalPeriod === "MONTH" ? "monthly" : item.rentalPeriod === "YEAR" ? "yearly" : "period not set"}` : "—",
      item.availableFrom && item.availableUntil
        ? `${formattedDate(item.availableFrom)} – ${formattedDate(item.availableUntil)}`
        : "—",
      item.price === null ? "—" : `RWF ${Number(item.price).toLocaleString("en-RW")}`,
      item.location ?? "—",
      item.viewCount.toLocaleString("en-RW"),
      `${item._count.customerInquiries} inquiries · ${item._count.media} files`,
      item.status.replaceAll("_", " "),
      formattedDate(item.createdAt),
    ],
  }));
  const title = productTitles[section] ?? productTitles.all;
  return (
    <SellerShell active="products" currentSubsection={section} sellerName={seller.name} title={title}>
      <SellerSectionHeading
        title={title}
        detail="Manage only the products you have submitted to ILS."
        action={
          <div className="flex flex-wrap gap-2">
            {section === "overview" ? (
              <Link className="inline-flex min-h-10 items-center rounded-lg border border-[#1768ac] bg-white px-4 py-2 text-sm font-semibold text-[#1768ac] hover:bg-blue-50" href="/seller/products?section=all">
                All products
              </Link>
            ) : null}
            <Link className="inline-flex min-h-10 items-center rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0b4d8c]" href="/seller/products?section=add">
              Add product
            </Link>
          </div>
        }
      />
      {section === "overview" ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <AdminStatCard icon="home" label="Total products" tone="blue" value={statusGroups.reduce((sum, item) => sum + item._count._all, 0)} />
            <AdminStatCard icon="check" label="Available products" tone="green" value={groupedCounts.get("APPROVED") ?? 0} />
            <AdminStatCard icon="clock" label="Pending approval" tone="yellow" value={groupedCounts.get("PENDING") ?? 0} />
            <AdminStatCard icon="check" label="Sold products" tone="violet" value={groupedCounts.get("SOLD") ?? 0} />
            <AdminStatCard icon="home" label="Rented products" tone="blue" value={groupedCounts.get("RENTED") ?? 0} />
            <AdminStatCard icon="clock" label="Rejected products" tone="yellow" value={groupedCounts.get("REJECTED") ?? 0} />
            <AdminStatCard icon="users" label="Total views" tone="violet" value={totalViews} />
            <AdminStatCard icon="check" label="Listing fees paid" tone="green" value={`RWF ${listingFeesPaid.toLocaleString("en-RW")}`} />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 text-base font-bold text-slate-900">Product status</h2>
              <AdminDonutChart centerLabel="products" slices={[
                { label: "Available", count: groupedCounts.get("APPROVED") ?? 0, color: "#16a36a" },
                { label: "Pending", count: groupedCounts.get("PENDING") ?? 0, color: "#e5a900" },
                { label: "Rejected", count: groupedCounts.get("REJECTED") ?? 0, color: "#dc4b4b" },
                { label: "Sold", count: groupedCounts.get("SOLD") ?? 0, color: "#1768ac" },
                { label: "Rented", count: groupedCounts.get("RENTED") ?? 0, color: "#7c5ce7" },
                { label: "Suspended / expired", count: (groupedCounts.get("SUSPENDED") ?? 0) + (groupedCounts.get("EXPIRED") ?? 0), color: "#94a3b8" },
              ]} />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 text-base font-bold text-slate-900">Sale vs rent</h2>
              <AdminDonutChart centerLabel="products" slices={[
                { label: "For sale", count: listingTypeGroups.find((item) => item.listingType === "SALE")?._count._all ?? 0, color: "#1768ac" },
                { label: "For rent", count: listingTypeGroups.find((item) => item.listingType === "RENT")?._count._all ?? 0, color: "#16a36a" },
              ]} />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 text-base font-bold text-slate-900">Monthly performance</h2>
              <p className="mb-4 text-xs text-slate-500">Products submitted during the last six months.</p>
              <AdminBarChart items={monthlyProducts} />
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 text-base font-bold text-slate-900">Product views</h2>
              <p className="mb-4 text-xs text-slate-500">Views on your most viewed products.</p>
              <AdminBarChart items={topViewedProducts.length
                ? topViewedProducts.map((item, index) => ({
                    label: item.title.slice(0, 24),
                    value: item.viewCount,
                    color: ["#1768ac", "#16a36a", "#7c5ce7", "#e5a900", "#dc4b4b", "#94a3b8"][index],
                  }))
                : [{ label: "No recorded views", value: 0, color: "#1768ac" }]} />
            </section>
          </div>
        </div>
      ) : null}
      {section === "add" ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            Listing fee: RWF {Number(feeMap.get("listing_sale_fee_rwf") ?? "500").toLocaleString("en-RW")} to sell · RWF {Number(feeMap.get("listing_rental_fee_rwf") ?? "300").toLocaleString("en-RW")} to rent. ILS verifies payment and approves every product.
          </div>
          <SellerListingForm />
        </div>
      ) : section !== "overview" ? (
        <>
          <SellerSearchForm query={query} section={section} />
          <SellerDataTable
            columns={["Category", "Type", "Availability", "Price", "Location", "Views", "Inquiries & files", "Status", "Submitted"]}
            rows={rows}
          />
          <SellerPagination hasNext={hasNext} page={page} query={query} section={section} />
          <p className="mt-3 text-right text-xs text-slate-500">{total.toLocaleString()} product{total === 1 ? "" : "s"}</p>
        </>
      ) : null}
    </SellerShell>
  );
}

async function SellerModuleContentPage({ params, searchParams }: Props) {
  const seller = await requireApprovedSeller();
  const { module } = await params;
  const queryParams = await searchParams;
  const sectionName = sellerSections.find((item) => item.id === module)?.id as SellerSection | undefined;
  if (!sectionName || sectionName === "overview") notFound();

  const validSections = sellerSections.find((item) => item.id === sectionName);
  if (!validSections) notFound();
  const subnavIds = sellerSubNavigation[sectionName].map((item) => item.id);
  const section = subnavIds.includes(queryParams.section ?? "")
    ? queryParams.section!
    : sellerDefaultSections[sectionName];
  const query = queryParams.q?.trim().slice(0, 100) ?? "";
  const pageValue = Number(queryParams.page ?? "1");
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? Math.min(pageValue, 100000) : 1;
  if (sectionName === "products") {
    return ProductsPage({ seller, section, query, page });
  }
  const sectionItem = sellerSubNavigation[sectionName].find((item) => item.id === section);
  return (
    <SellerShell active={sectionName} currentSubsection={section} sellerName={seller.name} title={sectionItem?.label ?? "Seller Dashboard"}>
      <SellerSectionHeading
        title={sectionItem?.label ?? "Seller Dashboard"}
        action={sectionName === "support" && section !== "create" ? (
          <Link className="inline-flex min-h-10 items-center rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0b4d8c]" href="/seller/support?section=create">
            Create Support
          </Link>
        ) : undefined}
      />
      <SellerModuleContent
        seller={seller}
        module={sectionName}
        page={page}
        query={query}
        section={section}
        connectAgentRequested={sectionName === "support" && queryParams.connectAgent === "1"}
      />
    </SellerShell>
  );
}

export default function SellerModulePage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f9fc] text-sm text-slate-500">
          Loading Seller Dashboard...
        </main>
      }
    >
      <SellerModuleContentPage {...props} />
    </Suspense>
  );
}
