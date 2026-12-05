import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import safeImageUrl from "@/lib/safe-image-url";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
  type DonutSlice,
} from "../admin-charts";
import AdminShell from "../admin-shell";
import AdminStatCard from "../admin-stat-card";
import EditRecordLink from "../edit-record-link";
import ViewRecordLink from "../view-record-link";
import ListingModerationActions from "./listing-moderation-actions";

const pageSize = 15;
const listingStatuses = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
  "SOLD",
  "RENTED",
  "EXPIRED",
] as const;

type ListingStatusFilter = (typeof listingStatuses)[number];
type SearchParams = Promise<{
  page?: string;
  q?: string;
  section?: string;
  status?: string;
}>;

const statusLabels: Record<ListingStatusFilter, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
  SOLD: "Sold",
  RENTED: "Rented",
  EXPIRED: "Expired",
};

const statusColors: Record<ListingStatusFilter, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-violet-50 text-violet-700",
  SOLD: "bg-sky-50 text-sky-800",
  RENTED: "bg-blue-50 text-blue-800",
  EXPIRED: "bg-slate-100 text-slate-600",
};

function isListingStatus(value: string): value is ListingStatusFilter {
  return listingStatuses.some((status) => status === value);
}

function getListingType(value: "SALE" | "RENT" | null) {
  if (value === "SALE") return "For sale";
  if (value === "RENT") return "For rent";
  return "—";
}

function getCategory(value: "HOUSE" | "LAND" | "CAR" | "OTHER" | null) {
  if (value === "HOUSE") return "House";
  if (value === "LAND") return "Land";
  if (value === "CAR") return "Vehicle";
  if (value === "OTHER") return "Other";
  return "Category pending";
}

function formatPrice(value: { toString(): string } | null) {
  if (!value) return "—";
  return `RWF ${Number(value.toString()).toLocaleString("en-RW")}`;
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(value);
}

async function ListingManagement({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }

  const params = await searchParams;
  const query = params.q?.trim().slice(0, 100) ?? "";
  const selectedStatus =
    params.status && isListingStatus(params.status) ? params.status : undefined;
  const section = params.section === "overview" ? "overview" : "all";
  const currentSubsection =
    section === "overview" ? "overview" : selectedStatus ?? "all";
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const where = {
    ...(selectedStatus ? { status: selectedStatus } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" as const } },
            { id: { contains: query, mode: "insensitive" as const } },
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
    totalCount,
    allListingsCount,
    saleCount,
    rentCount,
    pendingCount,
    approvedCount,
    rejectedCount,
    soldCount,
    rentedCount,
    expiredCount,
    suspendedCount,
    categoryCounts,
    assignedListingCount,
    monthlyListingRecords,
    locationGroups,
    listings,
  ] = await Promise.all([
    prisma.listing.count({ where }),
    prisma.listing.count(),
    prisma.listing.count({ where: { listingType: "SALE" } }),
    prisma.listing.count({ where: { listingType: "RENT" } }),
    prisma.listing.count({ where: { status: "PENDING" } }),
    prisma.listing.count({ where: { status: "APPROVED" } }),
    prisma.listing.count({ where: { status: "REJECTED" } }),
    prisma.listing.count({ where: { status: "SOLD" } }),
    prisma.listing.count({ where: { status: "RENTED" } }),
    prisma.listing.count({ where: { status: "EXPIRED" } }),
    prisma.listing.count({ where: { status: "SUSPENDED" } }),
    prisma.listing.groupBy({
      by: ["category"],
      _count: { _all: true },
    }),
    section === "overview"
      ? prisma.listing.count({ where: { assignedAgentId: { not: null } } })
      : Promise.resolve(0),
    section === "overview"
      ? prisma.listing.findMany({
          where: { createdAt: { gte: chartStartDate, lt: chartEndDate } },
          select: { createdAt: true, listingType: true },
        })
      : Promise.resolve([]),
    section === "overview"
      ? prisma.listing.groupBy({
          by: ["location"],
          where: { location: { not: null } },
          _count: { _all: true },
          orderBy: { _count: { id: "desc" } },
          take: 6,
        })
      : Promise.resolve([]),
    prisma.listing.findMany({
      where,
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
        imageUrls: true,
        status: true,
        createdAt: true,
        media: {
          where: { kind: "PHOTO" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true },
        },
        seller: { select: { name: true } },
        assignedAgent: { select: { name: true } },
      },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, pageCount);
  const statusCounts: Record<ListingStatusFilter, number> = {
    PENDING: pendingCount,
    APPROVED: approvedCount,
    REJECTED: rejectedCount,
    SUSPENDED: suspendedCount,
    SOLD: soldCount,
    RENTED: rentedCount,
    EXPIRED: expiredCount,
  };
  const metricCards = section === "overview"
    ? [
        {
          label: "Total listings",
          value: allListingsCount,
          icon: "home" as const,
          tone: "blue" as const,
        },
        {
          label: "For sale",
          value: saleCount,
          icon: "home" as const,
          tone: "green" as const,
        },
        {
          label: "For rent",
          value: rentCount,
          icon: "home" as const,
          tone: "violet" as const,
        },
        {
          label: "Approved",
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
      ]
    : selectedStatus
      ? [
          {
            label: statusLabels[selectedStatus],
            value: statusCounts[selectedStatus],
            icon: "clock" as const,
            tone: "yellow" as const,
          },
          {
            label: "Total listings",
            value: allListingsCount,
            icon: "home" as const,
            tone: "blue" as const,
          },
          {
            label: "Approved",
            value: approvedCount,
            icon: "check" as const,
            tone: "green" as const,
          },
          {
            label: "Pending",
            value: pendingCount,
            icon: "clock" as const,
            tone: "violet" as const,
          },
        ]
      : [
          {
            label: "Total listings",
            value: allListingsCount,
            icon: "home" as const,
            tone: "blue" as const,
          },
          {
            label: "Pending approval",
            value: pendingCount,
            icon: "clock" as const,
            tone: "yellow" as const,
          },
          {
            label: "Approved",
            value: approvedCount,
            icon: "check" as const,
            tone: "green" as const,
          },
          {
            label: "For sale",
            value: saleCount,
            icon: "home" as const,
            tone: "violet" as const,
          },
        ];
  const categorySlices: DonutSlice[] = categoryCounts.map((entry) => ({
    label: getCategory(entry.category),
    count: entry._count._all,
    color:
      entry.category === "HOUSE"
        ? "#1768ac"
        : entry.category === "LAND"
          ? "#80c813"
          : entry.category === "CAR"
            ? "#f2cb19"
            : entry.category === "OTHER"
              ? "#f97316"
              : "#94a3b8",
  }));
  const statusSlices: DonutSlice[] = [
    { label: "Pending", count: pendingCount, color: "#f2cb19" },
    { label: "Approved", count: approvedCount, color: "#80c813" },
    { label: "Rejected", count: rejectedCount, color: "#ef4444" },
    { label: "Suspended", count: suspendedCount, color: "#8b5cf6" },
    { label: "Sold", count: soldCount, color: "#1768ac" },
    { label: "Rented", count: rentedCount, color: "#0ea5e9" },
    { label: "Expired", count: expiredCount, color: "#94a3b8" },
  ];
  const listingTypeSlices: DonutSlice[] = [
    { label: "For sale", count: saleCount, color: "#1768ac" },
    { label: "For rent", count: rentCount, color: "#16a34a" },
    {
      label: "Type not specified",
      count: Math.max(0, allListingsCount - saleCount - rentCount),
      color: "#94a3b8",
    },
  ];
  const assignmentSlices: DonutSlice[] = [
    {
      label: "Agent assigned",
      count: assignedListingCount,
      color: "#8b5cf6",
    },
    {
      label: "No agent assigned",
      count: Math.max(0, allListingsCount - assignedListingCount),
      color: "#cbd5e1",
    },
  ];
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    timeZone: "UTC",
  });
  const chartMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(
      Date.UTC(
        chartNow.getUTCFullYear(),
        chartNow.getUTCMonth() - 5 + index,
        1,
      ),
    );
    return { key: date.toISOString().slice(0, 7), label: monthFormatter.format(date) };
  });
  const monthlyListingCounts = new Map<string, number[]>();
  for (const month of chartMonths) {
    monthlyListingCounts.set(month.key, [0, 0, 0]);
  }
  for (const listing of monthlyListingRecords) {
    const counts = monthlyListingCounts.get(
      listing.createdAt.toISOString().slice(0, 7),
    );
    if (!counts) continue;
    const index =
      listing.listingType === "SALE"
        ? 0
        : listing.listingType === "RENT"
          ? 1
          : 2;
    counts[index] = (counts[index] ?? 0) + 1;
  }
  const monthlyListingItems = chartMonths.map((month) => ({
    label: month.label,
    values: monthlyListingCounts.get(month.key) ?? [0, 0, 0],
  }));
  const monthlyListingSeries = [
    { label: "For sale", color: "#1768ac" },
    { label: "For rent", color: "#16a34a" },
    { label: "Type not specified", color: "#94a3b8" },
  ];
  const locationChartItems = locationGroups.length
    ? locationGroups.map((entry) => ({
        label: entry.location ?? "Not specified",
        value: entry._count._all,
        color: "#0ea5e9",
      }))
    : [{ label: "No recorded locations", value: 0, color: "#0ea5e9" }];
  const listingRows = listings.map((listing) => ({
    ...listing,
    previewImage:
      listing.media[0]
        ? `/api/admin/listings/${encodeURIComponent(listing.id)}/media/${encodeURIComponent(listing.media[0].id)}`
        : listing.imageUrls
            .map(safeImageUrl)
            .find((url): url is string => url !== null) ?? null,
  }));

  function pageHref(nextPage: number) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (selectedStatus) search.set("status", selectedStatus);
    search.set("page", String(nextPage));
    return `/admin/listings?${search.toString()}`;
  }

  return (
    <AdminShell
      active="listings"
      currentSubsection={currentSubsection}
      adminName={admin.name}
      breadcrumb="ILS Admin / Listings"
      title="Listing Management"
    >
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            {section === "overview"
              ? "Listings Overview"
              : selectedStatus
                ? `${statusLabels[selectedStatus]} Listings`
                : "All Listings"}
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricCards.map((item) => (
            <AdminStatCard
              icon={item.icon}
              key={item.label}
              label={item.label}
              tone={item.tone}
              value={item.value}
            />
          ))}
        </div>

        <section
          aria-label="Listings overview charts"
          className="mt-6 grid gap-5 xl:grid-cols-2"
          hidden={section !== "overview"}
        >
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                Listings by category
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Distribution across property categories
              </p>
            </div>
            {categoryCounts.length > 0 ? (
              <AdminDonutChart centerLabel="listings" slices={categorySlices} />
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                No listings have been recorded yet.
              </div>
            )}
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                Listing status
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Review, availability, and completion status
              </p>
            </div>
            <AdminDonutChart centerLabel="listings" slices={statusSlices} />
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                Sale vs rent
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Listings by intended transaction type
              </p>
            </div>
            <AdminDonutChart centerLabel="listings" slices={listingTypeSlices} />
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                Agent assignment
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Listings with and without an assigned agent
              </p>
            </div>
            <AdminDonutChart centerLabel="listings" slices={assignmentSlices} />
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                New listings by month
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Submissions over the last six months by sale or rental type
              </p>
            </div>
            <AdminGroupedBarChart
              items={monthlyListingItems}
              series={monthlyListingSeries}
            />
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                Listings by location
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Locations with the most recorded listings
              </p>
            </div>
            <AdminBarChart items={locationChartItems} />
          </article>
        </section>

        <section
          className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          hidden={section === "overview"}
        >
          <div className="border-b border-slate-200 px-5 pt-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {selectedStatus
                    ? `${selectedStatus.charAt(0)}${selectedStatus.slice(1).toLowerCase()} Listings`
                    : "All Listings"}
                </h2>
              </div>
              <span className="text-sm text-slate-500">
                {totalCount.toLocaleString()} records
              </span>
            </div>
          </div>

          <form
            action="/admin/listings"
            className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"
            method="get"
          >
            {selectedStatus ? (
              <input name="status" type="hidden" value={selectedStatus} />
            ) : null}
            <label className="sr-only" htmlFor="listing-search">
              Search listings
            </label>
            <input
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm"
              defaultValue={query}
              id="listing-search"
              maxLength={100}
              name="q"
              placeholder="Search title or listing ID"
              type="search"
            />
            <button
              className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white transition hover:bg-[#0b4d8c]"
              type="submit"
            >
              Search
            </button>
          </form>

          {listings.length > 0 ? (
            <>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="admin-data-table w-full min-w-[1540px] text-left">
                  <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">Photo</th>
                      <th className="px-4 py-3.5">Listing / ID</th>
                      <th className="px-4 py-3.5">Seller</th>
                      <th className="px-4 py-3.5">Assigned agent</th>
                      <th className="px-4 py-3.5">Price</th>
                      <th className="px-4 py-3.5">Buy / rent</th>
                      <th className="px-4 py-3.5">Location</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Upload date</th>
                      <th className="px-4 py-3.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {listingRows.map((listing) => (
                      <tr
                        className="align-top transition-colors hover:bg-blue-50/40"
                        key={listing.id}
                      >
                        <td className="px-4 py-3">
                          {listing.previewImage ? (
                            <span
                              aria-label={`Photo of ${listing.title}`}
                              className="block size-12 rounded-lg border border-slate-200 bg-slate-100 bg-cover bg-center"
                              role="img"
                              style={{
                                backgroundImage: `url("${listing.previewImage}")`,
                              }}
                            />
                          ) : (
                            <span
                              aria-label="No photo available"
                              className="flex size-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-[9px] font-semibold text-slate-400"
                              role="img"
                            >
                              No photo
                            </span>
                          )}
                        </td>
                        <td className="max-w-[260px] px-4 py-3">
                          <Link
                            className="block truncate text-sm font-semibold text-[#1768ac] hover:underline"
                            href={`/admin/listings/${listing.id}`}
                          >
                            {listing.title}
                          </Link>
                          <span className="mt-1 block text-xs text-slate-500">
                            {getCategory(listing.category)}
                          </span>
                          <span className="mt-1 block max-w-[220px] truncate font-mono text-[10px] text-slate-400">
                            {listing.id}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">
                          {listing.seller?.name ?? "Not assigned"}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">
                          {listing.assignedAgent?.name ?? "Not assigned"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="text-sm font-semibold text-slate-800">
                            {formatPrice(listing.price)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">
                          {getListingType(listing.listingType)}
                        </td>
                        <td className="max-w-[180px] px-4 py-3 text-sm text-slate-700">
                          <span className="block truncate">
                            {listing.location ?? "Not provided"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[listing.status]}`}
                          >
                            {statusLabels[listing.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                          {formatDate(listing.createdAt)}
                        </td>
                        <td className="min-w-[270px] px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <ViewRecordLink
                              href={`/admin/listings/${listing.id}`}
                              label="listing"
                            />
                            <EditRecordLink
                              href={`/admin/listings/${listing.id}/edit`}
                              label="listing"
                            />
                            <ListingModerationActions
                              listingId={listing.id}
                              status={listing.status}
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
                No listings found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try another search or status filter.
              </p>
            </div>
          )}
        </section>
    </AdminShell>
  );
}

export default function ListingsPage(props: { searchParams: SearchParams }) {
  return <ListingManagement searchParams={props.searchParams} />;
}
