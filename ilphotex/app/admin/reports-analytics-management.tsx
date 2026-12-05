import AdminShell from "./admin-shell";
import AdminStatCard, {
  type AdminStatIcon,
  type AdminStatTone,
} from "./admin-stat-card";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
  type DonutSlice,
} from "./admin-charts";
import RecordPdfActions from "./record-pdf-actions";
import ViewRecordLink from "./view-record-link";
import { getPrisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

type ReportSection =
  | "general"
  | "listings"
  | "sellers"
  | "agents"
  | "customers"
  | "sales"
  | "rentals"
  | "payments"
  | "commission"
  | "location";

type SearchParams = {
  category?: string;
  district?: string;
  from?: string;
  province?: string;
  section?: string;
  to?: string;
};

type ReportsAnalyticsManagementProps = {
  adminName: string;
  searchParams: SearchParams;
};

type FilterOption = { value: string; label: string };
type ReportRow = {
  id: string;
  name: string;
  detail: string;
  status: string;
  date: Date | null;
  href?: string;
};
type ReportCard = {
  label: string;
  value: number | string;
  icon: AdminStatIcon;
  tone: AdminStatTone;
};

const sections = [
  "general",
  "listings",
  "sellers",
  "agents",
  "customers",
  "sales",
  "rentals",
  "payments",
  "commission",
  "location",
] as const satisfies readonly ReportSection[];

const sectionTitles: Record<ReportSection, string> = {
  general: "General System Reports",
  listings: "Listings Reports",
  sellers: "Seller Reports",
  agents: "Agent Reports",
  customers: "Customer Reports",
  sales: "Sales Reports",
  rentals: "Rentals Reports",
  payments: "Payments & Revenue Reports",
  commission: "Commission Reports",
  location: "Location Reports",
};

const listingCategories = [
  { value: "HOUSE", label: "House" },
  { value: "LAND", label: "Land" },
  { value: "CAR", label: "Car" },
  { value: "OTHER", label: "Other" },
] as const;
const sellerStatuses = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
const agentStatuses = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] as const;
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
const commissionStatuses = ["PENDING", "APPROVED", "PAID", "VOID"] as const;
const reportColors = [
  "#1768ac",
  "#80c813",
  "#f2cb19",
  "#ef4444",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
];
const statusColorMap: Record<string, string> = {
  APPROVED: "#80c813",
  COMPLETED: "#80c813",
  PAID: "#80c813",
  SOLD: "#80c813",
  RENTED: "#80c813",
  PENDING: "#f2cb19",
  IN_PROGRESS: "#1768ac",
  FAILED: "#ef4444",
  REJECTED: "#ef4444",
  REFUNDED: "#8b5cf6",
  SUSPENDED: "#8b5cf6",
  VOID: "#94a3b8",
  CANCELLED: "#94a3b8",
  EXPIRED: "#94a3b8",
};

const categoryFilters: Record<ReportSection, FilterOption[]> = {
  general: [
    { value: "listings", label: "Listings" },
    { value: "sellers", label: "Sellers" },
    { value: "agents", label: "Agents" },
    { value: "customers", label: "Customers" },
    { value: "sales", label: "Sales" },
    { value: "rentals", label: "Rentals" },
    { value: "payments", label: "Payments" },
    { value: "commission", label: "Commissions" },
  ],
  listings: [...listingCategories],
  sellers: sellerStatuses.map((status) => ({
    value: status,
    label: status.replaceAll("_", " "),
  })),
  agents: agentStatuses.map((status) => ({
    value: status,
    label: status.replaceAll("_", " "),
  })),
  customers: [
    { value: "ACTIVE", label: "Active" },
    { value: "INACTIVE", label: "Inactive" },
  ],
  sales: [...listingCategories],
  rentals: [...listingCategories],
  payments: [
    { value: "LISTING_SALE_FEE", label: "Sale listing fee" },
    { value: "LISTING_RENTAL_FEE", label: "Rental listing fee" },
    { value: "PROPERTY_TRANSACTION", label: "Property transaction" },
    { value: "OTHER", label: "Other" },
  ],
  commission: commissionStatuses.map((status) => ({
    value: status,
    label: status.replaceAll("_", " "),
  })),
  location: [...listingCategories],
};

function isReportSection(value: string | undefined): value is ReportSection {
  return sections.some((section) => section === value);
}

function parseDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? null
    : parsed;
}

function formatRwf(value: { toString(): string } | number | null | undefined) {
  const amount = typeof value === "number" ? value : Number(value?.toString() ?? 0);
  return `RWF ${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function formatDate(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function humanize(value: string | null | undefined) {
  if (!value) return "Not provided";
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function ReportFilters({
  section,
  from,
  to,
  category,
  options,
  province,
  district,
}: {
  section: ReportSection;
  from: string;
  to: string;
  category: string;
  options: FilterOption[];
  province: string;
  district: string;
}) {
  return (
    <form
      action=""
      className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      method="get"
    >
      <input name="section" type="hidden" value={section} />
      <label className="text-xs font-semibold text-slate-600">
        From
        <input
          className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={from}
          name="from"
          type="date"
        />
      </label>
      <label className="text-xs font-semibold text-slate-600">
        To
        <input
          className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={to}
          name="to"
          type="date"
        />
      </label>
      <label className="text-xs font-semibold text-slate-600">
        Category
        <select
          className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={category}
          name="category"
        >
          <option value="">All categories</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-600">
        Province
        <input
          className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={province}
          maxLength={100}
          name="province"
          placeholder="Any province"
        />
      </label>
      <label className="text-xs font-semibold text-slate-600">
        District
        <input
          className="mt-1 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={district}
          maxLength={100}
          name="district"
          placeholder="Any district"
        />
      </label>
      <div className="flex items-end">
        <button
          className="h-10 w-full rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
          type="submit"
        >
          Apply filters
        </button>
      </div>
    </form>
  );
}

function ReportTable({ rows }: { rows: ReportRow[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <h3 className="text-base font-bold text-slate-900">Report details</h3>
        <span className="text-sm text-slate-500">
          {rows.length.toLocaleString()} records
        </span>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="admin-data-table w-full min-w-[760px] text-left">
            <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
              <tr>
                <th className="px-4 py-3">Record</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">Status / Count</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">View details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr className="hover:bg-blue-50/40" key={row.id}>
                  <td className="px-4 py-3">
                    <span className="block max-w-[260px] truncate text-sm font-semibold text-slate-800">
                      {row.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {row.id}
                    </span>
                  </td>
                  <td className="max-w-[360px] px-4 py-3 text-sm text-slate-600">
                    {row.detail}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {row.status}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                    {formatDate(row.date)}
                  </td>
                  <td className="px-4 py-3">
                    {row.href ? (
                      <ViewRecordLink href={row.href} label="report record" />
                    ) : (
                      <span className="text-xs text-slate-400">Summary</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-12 text-center text-sm text-slate-500">
          No records match these report filters.
        </p>
      )}
    </section>
  );
}

function makeSlices(
  entries: readonly { value: string; label: string; color?: string }[],
  counts: Map<string, number>,
): DonutSlice[] {
  return entries.map((entry, index) => ({
    label: entry.label,
    count: counts.get(entry.value) ?? 0,
    color: entry.color ?? reportColors[index % reportColors.length],
  }));
}

function dateQueryString(values: {
  section: string;
  from: string;
  to: string;
  category: string;
  province: string;
  district: string;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
  }
  return `/admin/reports?${params.toString()}`;
}

export default async function ReportsAnalyticsManagement({
  adminName,
  searchParams,
}: ReportsAnalyticsManagementProps) {
  const section = isReportSection(searchParams.section)
    ? searchParams.section
    : "general";
  const prisma = getPrisma();
  const now = new Date();
  const defaultFrom = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29),
  );
  const defaultTo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const parsedFrom = parseDate(searchParams.from);
  const parsedTo = parseDate(searchParams.to);
  const dateError =
    (searchParams.from !== undefined && !parsedFrom) ||
    (searchParams.to !== undefined && !parsedTo) ||
    Boolean(parsedFrom && parsedTo && parsedFrom > parsedTo);
  const fromDate = parsedFrom ?? defaultFrom;
  const toDate = parsedTo ?? defaultTo;
  const options = categoryFilters[section];
  const requestedCategory = searchParams.category?.trim() ?? "";
  const categoryError =
    Boolean(requestedCategory) &&
    !options.some((option) => option.value === requestedCategory);
  const category = categoryError ? "" : requestedCategory;
  const province = searchParams.province?.trim().slice(0, 100) ?? "";
  const district = searchParams.district?.trim().slice(0, 100) ?? "";
  const filterError = dateError || categoryError;
  const range = filterError
    ? { gte: now, lt: now }
    : {
        gte: fromDate,
        lt: new Date(toDate.getTime() + 24 * 60 * 60 * 1000),
      };
  const textFilter = (value: string) => ({
    contains: value,
    mode: "insensitive" as const,
  });
  const listingCategory = listingCategories.find(
    (option) => option.value === category,
  )?.value;
  const profileLocation = {
    ...(province ? { province: textFilter(province) } : {}),
    ...(district ? { district: textFilter(district) } : {}),
  };
  const listingLocation =
    province || district
      ? {
          AND: [
            ...(province ? [{ location: textFilter(province) }] : []),
            ...(district ? [{ location: textFilter(district) }] : []),
          ],
        }
      : {};
  const listingWhere: Prisma.ListingWhereInput = {
    createdAt: range,
    ...(listingCategory ? { category: listingCategory } : {}),
    ...listingLocation,
  };
  const sellerWhere: Prisma.MarketplaceUserWhereInput = {
    role: "SELLER",
    createdAt: range,
    ...profileLocation,
    ...(sellerStatuses.includes(category as (typeof sellerStatuses)[number])
      ? { sellerStatus: category as (typeof sellerStatuses)[number] }
      : {}),
  };
  const agentWhere: Prisma.AgentWhereInput = {
    createdAt: range,
    ...profileLocation,
    ...(agentStatuses.includes(category as (typeof agentStatuses)[number])
      ? { status: category as (typeof agentStatuses)[number] }
      : {}),
  };
  const customerWhere: Prisma.MarketplaceUserWhereInput = {
    role: "CUSTOMER",
    createdAt: range,
    ...profileLocation,
    ...(category === "ACTIVE"
      ? { isActive: true }
      : category === "INACTIVE"
        ? { isActive: false }
        : {}),
  };
  const transactionLocationFilters: Prisma.PropertyTransactionWhereInput[] = [];
  if (province) {
    transactionLocationFilters.push({
      OR: [
        { listing: { location: textFilter(province) } },
        { seller: { province: textFilter(province) } },
        { agent: { province: textFilter(province) } },
        { customer: { province: textFilter(province) } },
      ],
    });
  }
  if (district) {
    transactionLocationFilters.push({
      OR: [
        { listing: { location: textFilter(district) } },
        { seller: { district: textFilter(district) } },
        { agent: { district: textFilter(district) } },
        { customer: { district: textFilter(district) } },
      ],
    });
  }
  const transactionWhere: Prisma.PropertyTransactionWhereInput = {
    createdAt: range,
    ...(section === "sales" ? { transactionType: "SALE" } : {}),
    ...(section === "rentals" ? { transactionType: "RENT" } : {}),
    ...(listingCategory ? { listing: { category: listingCategory } } : {}),
    ...(transactionLocationFilters.length
      ? { AND: transactionLocationFilters }
      : {}),
  };
  const paymentLocationFilters: Prisma.PaymentWhereInput[] = [];
  if (province) {
    paymentLocationFilters.push({
      OR: [
        { payer: { province: textFilter(province) } },
        { listing: { location: textFilter(province) } },
        { transaction: { listing: { location: textFilter(province) } } },
        { transaction: { seller: { province: textFilter(province) } } },
        { transaction: { agent: { province: textFilter(province) } } },
        { transaction: { customer: { province: textFilter(province) } } },
      ],
    });
  }
  if (district) {
    paymentLocationFilters.push({
      OR: [
        { payer: { district: textFilter(district) } },
        { listing: { location: textFilter(district) } },
        { transaction: { listing: { location: textFilter(district) } } },
        { transaction: { seller: { district: textFilter(district) } } },
        { transaction: { agent: { district: textFilter(district) } } },
        { transaction: { customer: { district: textFilter(district) } } },
      ],
    });
  }
  const paymentWhere: Prisma.PaymentWhereInput = {
    createdAt: range,
    ...(section === "payments" && category
      ? { purpose: category as Prisma.PaymentWhereInput["purpose"] }
      : {}),
    ...(paymentLocationFilters.length ? { AND: paymentLocationFilters } : {}),
  };
  const commissionLocationFilters: Prisma.AgentCommissionWhereInput[] = [];
  if (province) {
    commissionLocationFilters.push({
      OR: [
        { agent: { province: textFilter(province) } },
        { transaction: { listing: { location: textFilter(province) } } },
        { transaction: { seller: { province: textFilter(province) } } },
        { transaction: { customer: { province: textFilter(province) } } },
      ],
    });
  }
  if (district) {
    commissionLocationFilters.push({
      OR: [
        { agent: { district: textFilter(district) } },
        { transaction: { listing: { location: textFilter(district) } } },
        { transaction: { seller: { district: textFilter(district) } } },
        { transaction: { customer: { district: textFilter(district) } } },
      ],
    });
  }
  const commissionWhere: Prisma.AgentCommissionWhereInput = {
    createdAt: range,
    ...(commissionStatuses.includes(category as (typeof commissionStatuses)[number])
      ? { status: category as (typeof commissionStatuses)[number] }
      : {}),
    ...(commissionLocationFilters.length
      ? { AND: commissionLocationFilters }
      : {}),
  };
  const salesWhere: Prisma.PropertyTransactionWhereInput = {
    ...transactionWhere,
    transactionType: "SALE",
  };
  const rentalsWhere: Prisma.PropertyTransactionWhereInput = {
    ...transactionWhere,
    transactionType: "RENT",
  };

  let cards: ReportCard[] = [];
  let rows: ReportRow[] = [];
  let slices: DonutSlice[] = [];
  let bars: { label: string; value: number; color: string }[] = [];
  const additionalDonutCharts: {
    title: string;
    description: string;
    slices: DonutSlice[];
  }[] = [];
  const additionalBarCharts: {
    title: string;
    description: string;
    items: { label: string; value: number; color: string }[];
  }[] = [];
  const additionalGroupedCharts: {
    title: string;
    description: string;
    items: { label: string; values: number[] }[];
    series: { label: string; color: string }[];
  }[] = [];
  let donutTitle = "";
  let donutDescription = "";
  let barTitle = "";
  let barDescription = "";
  const reportDescription =
    "Reports are generated from persisted ILS records using the selected date and location filters.";

  if (!filterError) {
    if (section === "general") {
      const selectedEntity = category || "";
      const [
        listings,
        sellers,
        agents,
        customers,
        sales,
        rentals,
        payments,
        commissions,
        listingStatusGroups,
        listingCategoryGroups,
        sellerStatusGroups,
        agentStatusGroups,
        customerActivityGroups,
        transactionStatusGroups,
        salesStatusGroups,
        rentalsStatusGroups,
        paymentStatusGroups,
        commissionStatusGroups,
      ] =
        await Promise.all([
          !selectedEntity || selectedEntity === "listings"
            ? prisma.listing.count({ where: listingWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "sellers"
            ? prisma.marketplaceUser.count({ where: sellerWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "agents"
            ? prisma.agent.count({ where: agentWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "customers"
            ? prisma.marketplaceUser.count({ where: customerWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "sales"
            ? prisma.propertyTransaction.count({ where: salesWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "rentals"
            ? prisma.propertyTransaction.count({ where: rentalsWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "payments"
            ? prisma.payment.count({ where: paymentWhere })
            : Promise.resolve(0),
          !selectedEntity || selectedEntity === "commission"
            ? prisma.agentCommission.count({ where: commissionWhere })
            : Promise.resolve(0),
          prisma.listing.groupBy({
            by: ["status"],
            where: listingWhere,
            _count: { _all: true },
          }),
          prisma.listing.groupBy({
            by: ["category"],
            where: listingWhere,
            _count: { _all: true },
          }),
          prisma.marketplaceUser.groupBy({
            by: ["sellerStatus"],
            where: sellerWhere,
            _count: { _all: true },
          }),
          prisma.agent.groupBy({
            by: ["status"],
            where: agentWhere,
            _count: { _all: true },
          }),
          prisma.marketplaceUser.groupBy({
            by: ["isActive"],
            where: customerWhere,
            _count: { _all: true },
          }),
          prisma.propertyTransaction.groupBy({
            by: ["status"],
            where: transactionWhere,
            _count: { _all: true },
          }),
          prisma.propertyTransaction.groupBy({
            by: ["status"],
            where: salesWhere,
            _count: { _all: true },
          }),
          prisma.propertyTransaction.groupBy({
            by: ["status"],
            where: rentalsWhere,
            _count: { _all: true },
          }),
          prisma.payment.groupBy({
            by: ["status"],
            where: paymentWhere,
            _count: { _all: true },
          }),
          prisma.agentCommission.groupBy({
            by: ["status"],
            where: commissionWhere,
            _count: { _all: true },
          }),
        ]);
      const summary = [
        { id: "listings", name: "Listings", value: listings, section: "listings" },
        { id: "sellers", name: "Sellers", value: sellers, section: "sellers" },
        { id: "agents", name: "Agents", value: agents, section: "agents" },
        { id: "customers", name: "Customers", value: customers, section: "customers" },
        { id: "sales", name: "Sales", value: sales, section: "sales" },
        { id: "rentals", name: "Rentals", value: rentals, section: "rentals" },
        { id: "payments", name: "Payments", value: payments, section: "payments" },
        {
          id: "commission",
          name: "Agent commissions",
          value: commissions,
          section: "commission",
        },
      ].filter((entry) => !selectedEntity || entry.id === selectedEntity);
      cards = summary.map((entry, index) => ({
        label: entry.name,
        value: entry.value,
        icon: index === 1 || index === 2 || index === 3 ? "users" : "home",
        tone: index % 2 ? "green" : "blue",
      }));
      bars = summary.map((entry, index) => ({
        label: entry.name,
        value: entry.value,
        color: reportColors[index % reportColors.length],
      }));
      rows = summary.map((entry) => ({
        id: entry.id,
        name: entry.name,
        detail: `Records created during the selected period`,
        status: entry.value.toLocaleString(),
        date: null,
        href: dateQueryString({
          section: entry.section,
          from: fromDate.toISOString().slice(0, 10),
          to: toDate.toISOString().slice(0, 10),
          category: "",
          province,
          district,
        }),
      }));
      barTitle = "System activity by category";
      barDescription = "Record counts for each ILS business area";

      const monthlyStart = new Date(
        Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth() - 11, 1),
      );
      const monthlyRange = {
        gte: fromDate > monthlyStart ? fromDate : monthlyStart,
        lt: new Date(toDate.getTime() + 24 * 60 * 60 * 1000),
      };
      const monthlySeries = [
        {
          entity: "listings",
          label: "Listings",
          color: "#075d91",
          load: () =>
            prisma.listing.findMany({
              where: { ...listingWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "sellers",
          label: "Sellers",
          color: "#16a7d1",
          load: () =>
            prisma.marketplaceUser.findMany({
              where: { ...sellerWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "agents",
          label: "Agents",
          color: "#13b89a",
          load: () =>
            prisma.agent.findMany({
              where: { ...agentWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "customers",
          label: "Customers",
          color: "#8b5cf6",
          load: () =>
            prisma.marketplaceUser.findMany({
              where: { ...customerWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "sales",
          label: "Sales",
          color: "#f97316",
          load: () =>
            prisma.propertyTransaction.findMany({
              where: { ...salesWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "rentals",
          label: "Rentals",
          color: "#16a34a",
          load: () =>
            prisma.propertyTransaction.findMany({
              where: { ...rentalsWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "payments",
          label: "Payments",
          color: "#1768ac",
          load: () =>
            prisma.payment.findMany({
              where: { ...paymentWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
        {
          entity: "commission",
          label: "Commissions",
          color: "#f2cb19",
          load: () =>
            prisma.agentCommission.findMany({
              where: { ...commissionWhere, createdAt: monthlyRange },
              select: { createdAt: true },
            }),
        },
      ];
      const visibleMonthlySeries = selectedEntity
        ? monthlySeries.filter((series) => series.entity === selectedEntity)
        : monthlySeries.slice(0, 3);
      const monthlyRecords = await Promise.all(
        visibleMonthlySeries.map((series) => series.load()),
      );
      const firstChartMonth = new Date(
        Date.UTC(
          monthlyRange.gte.getUTCFullYear(),
          monthlyRange.gte.getUTCMonth(),
          1,
        ),
      );
      const monthCount =
        (toDate.getUTCFullYear() - firstChartMonth.getUTCFullYear()) * 12 +
        toDate.getUTCMonth() -
        firstChartMonth.getUTCMonth() +
        1;
      const monthlyStarts = Array.from({ length: monthCount }, (_, index) =>
        new Date(
          Date.UTC(
            firstChartMonth.getUTCFullYear(),
            firstChartMonth.getUTCMonth() + index,
            1,
          ),
        ),
      );
      additionalGroupedCharts.push({
        title: selectedEntity
          ? `Monthly ${humanize(selectedEntity).toLowerCase()}`
          : "Monthly registrations",
        description:
          "Records created within the selected filters · up to the 12 most recent months",
        series: visibleMonthlySeries.map(({ label, color }) => ({
          label,
          color,
        })),
        items: monthlyStarts.map((monthStart) => {
          const monthEnd = new Date(
            Date.UTC(
              monthStart.getUTCFullYear(),
              monthStart.getUTCMonth() + 1,
              1,
            ),
          );
          return {
            label: new Intl.DateTimeFormat("en-RW", {
              month: "short",
              year: "2-digit",
              timeZone: "UTC",
            }).format(monthStart),
            values: monthlyRecords.map(
              (records) =>
                records.filter(
                  (record) =>
                    record.createdAt >= monthlyRange.gte &&
                    record.createdAt < monthlyRange.lt &&
                    record.createdAt >= monthStart &&
                    record.createdAt < monthEnd,
                ).length,
            ),
          };
        }),
      });

      const listingStatusesByCount = new Map(
        listingStatusGroups.map((group) => [
          group.status,
          group._count._all,
        ]),
      );
      const listingCategoriesByCount = new Map(
        listingCategoryGroups.map((group) => [
          group.category ?? "NOT_PROVIDED",
          group._count._all,
        ]),
      );
      const sellerStatusesByCount = new Map(
        sellerStatusGroups.map((group) => [
          group.sellerStatus ?? "NOT_REVIEWED",
          group._count._all,
        ]),
      );
      const agentStatusesByCount = new Map(
        agentStatusGroups.map((group) => [
          group.status,
          group._count._all,
        ]),
      );
      const customerActivityByCount = new Map(
        customerActivityGroups.map((group) => [
          group.isActive ? "ACTIVE" : "INACTIVE",
          group._count._all,
        ]),
      );
      const allTransactionStatusesByCount = new Map(
        transactionStatusGroups.map((group) => [
          group.status,
          group._count._all,
        ]),
      );
      const saleStatusesByCount = new Map(
        salesStatusGroups.map((group) => [group.status, group._count._all]),
      );
      const rentalStatusesByCount = new Map(
        rentalsStatusGroups.map((group) => [group.status, group._count._all]),
      );
      const paymentStatusesByCount = new Map(
        paymentStatusGroups.map((group) => [group.status, group._count._all]),
      );
      const commissionStatusesByCount = new Map(
        commissionStatusGroups.map((group) => [
          group.status,
          group._count._all,
        ]),
      );
      const showEntityChart = (entity: string) =>
        !selectedEntity || selectedEntity === entity;

      if (showEntityChart("listings")) {
        additionalDonutCharts.push(
          {
            title: "Listing status",
            description: "Listing approval and lifecycle status",
            slices: makeSlices(
              listingStatuses.map((status) => ({
                value: status,
                label: humanize(status),
                color: statusColorMap[status] ?? reportColors[0],
              })),
              listingStatusesByCount,
            ),
          },
          {
            title: "Listings by category",
            description: "Property types in the selected report period",
            slices: makeSlices(
              [
                ...listingCategories.map((entry) => ({
                  value: entry.value,
                  label: entry.label,
                })),
                {
                  value: "NOT_PROVIDED",
                  label: "Not provided",
                  color: "#94a3b8",
                },
              ],
              listingCategoriesByCount,
            ),
          },
        );
      }
      if (showEntityChart("sellers")) {
        additionalDonutCharts.push({
          title: "Seller status",
          description: "Seller account review status",
          slices: makeSlices(
            [
              ...sellerStatuses.map((status) => ({
                value: status,
                label: humanize(status),
                color: statusColorMap[status] ?? reportColors[0],
              })),
              {
                value: "NOT_REVIEWED",
                label: "Not reviewed",
                color: "#94a3b8",
              },
            ],
            sellerStatusesByCount,
          ),
        });
      }
      if (showEntityChart("agents")) {
        additionalDonutCharts.push({
          title: "Agent status",
          description: "Agent account review status",
          slices: makeSlices(
            agentStatuses.map((status) => ({
              value: status,
              label: humanize(status),
              color: statusColorMap[status] ?? reportColors[0],
            })),
            agentStatusesByCount,
          ),
        });
      }
      if (showEntityChart("customers")) {
        additionalDonutCharts.push({
          title: "Customer activity",
          description: "Active and inactive customer accounts",
          slices: [
            {
              label: "Active",
              count: customerActivityByCount.get("ACTIVE") ?? 0,
              color: "#80c813",
            },
            {
              label: "Inactive",
              count: customerActivityByCount.get("INACTIVE") ?? 0,
              color: "#94a3b8",
            },
          ],
        });
      }
      if (
        showEntityChart("sales") ||
        showEntityChart("rentals")
      ) {
        const transactionStatusesForChart = selectedEntity === "sales"
          ? saleStatusesByCount
          : selectedEntity === "rentals"
            ? rentalStatusesByCount
            : allTransactionStatusesByCount;
        additionalDonutCharts.push({
          title:
            selectedEntity === "sales"
              ? "Sales status"
              : selectedEntity === "rentals"
                ? "Rental status"
                : "Property transaction status",
          description: "Property transaction completion status",
          slices: makeSlices(
            [
              { value: "PENDING", label: "Pending", color: "#f2cb19" },
              { value: "COMPLETED", label: "Completed", color: "#80c813" },
              { value: "FAILED", label: "Failed", color: "#ef4444" },
              { value: "CANCELLED", label: "Cancelled", color: "#94a3b8" },
            ],
            transactionStatusesForChart,
          ),
        });
        additionalBarCharts.push({
          title: "Sales vs rentals",
          description: "Property transaction counts by type",
          items: [
            { label: "Sales", value: sales, color: "#1768ac" },
            { label: "Rentals", value: rentals, color: "#16a34a" },
          ],
        });
      }
      if (showEntityChart("payments")) {
        additionalDonutCharts.push({
          title: "Payment status",
          description: "Payment verification and refund status",
          slices: makeSlices(
            paymentStatuses.map((status) => ({
              value: status,
              label: humanize(status),
              color: statusColorMap[status] ?? reportColors[0],
            })),
            paymentStatusesByCount,
          ),
        });
      }
      if (showEntityChart("commission")) {
        additionalDonutCharts.push({
          title: "Agent commission status",
          description: "Commission approval and payout status",
          slices: makeSlices(
            commissionStatuses.map((status) => ({
              value: status,
              label: humanize(status),
              color: statusColorMap[status] ?? reportColors[0],
            })),
            commissionStatusesByCount,
          ),
        });
      }
    } else if (section === "listings" || section === "location") {
      const [total, statusGroups, categoryGroups, locationGroups, records] =
        await Promise.all([
          prisma.listing.count({ where: listingWhere }),
          prisma.listing.groupBy({
            by: ["status"],
            where: listingWhere,
            _count: { _all: true },
          }),
          prisma.listing.groupBy({
            by: ["category"],
            where: listingWhere,
            _count: { _all: true },
          }),
          prisma.listing.groupBy({
            by: ["location"],
            where: listingWhere,
            _count: { _all: true },
            orderBy: { _count: { location: "desc" } },
            take: 10,
          }),
          prisma.listing.findMany({
            where: listingWhere,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              title: true,
              category: true,
              listingType: true,
              location: true,
              status: true,
              createdAt: true,
            },
          }),
        ]);
      const statusCounts = new Map(
        statusGroups.map((group) => [group.status, group._count._all]),
      );
      cards = [
        { label: "Listings in report", value: total, icon: "home", tone: "blue" },
        {
          label: "Approved",
          value: statusCounts.get("APPROVED") ?? 0,
          icon: "check",
          tone: "green",
        },
        {
          label: "Pending review",
          value: statusCounts.get("PENDING") ?? 0,
          icon: "clock",
          tone: "yellow",
        },
      ];
      slices = makeSlices(
        listingStatuses.map((status) => ({
          value: status,
          label: humanize(status),
          color: statusColorMap[status] ?? reportColors[0],
        })),
        statusCounts,
      );
      if (section === "location") {
        bars = locationGroups.map((group, index) => ({
          label: group.location ?? "Not provided",
          value: group._count._all,
          color: reportColors[index % reportColors.length],
        }));
        donutTitle = "Listing status";
        donutDescription = "Current status of listings in the selected report";
        barTitle = "Listings by location";
        barDescription = "Top locations by listing count";
      } else {
        const categoryCounts = new Map(
          categoryGroups.map((group) => [
            group.category ?? "NOT_PROVIDED",
            group._count._all,
          ]),
        );
        bars = [
          ...listingCategories.map((entry, index) => ({
            label: entry.label,
            value: categoryCounts.get(entry.value) ?? 0,
            color: reportColors[index % reportColors.length],
          })),
          ...(categoryCounts.has("NOT_PROVIDED")
            ? [
                {
                  label: "Not provided",
                  value: categoryCounts.get("NOT_PROVIDED") ?? 0,
                  color: "#94a3b8",
                },
              ]
            : []),
        ];
        donutTitle = "Listing status";
        donutDescription = "Listings grouped by review and publication status";
        barTitle = "Listings by category";
        barDescription = "Property category distribution";
      }
      rows = records.map((record) => ({
        id: record.id,
        name: record.title,
        detail: [
          humanize(record.category),
          humanize(record.listingType),
          record.location,
        ]
          .filter(Boolean)
          .join(" · "),
        status: humanize(record.status),
        date: record.createdAt,
        href: `/admin/listings/${encodeURIComponent(record.id)}`,
      }));
    } else if (section === "sellers") {
      const [total, statusGroups, provinceGroups, records] = await Promise.all([
        prisma.marketplaceUser.count({ where: sellerWhere }),
        prisma.marketplaceUser.groupBy({
          by: ["sellerStatus"],
          where: sellerWhere,
          _count: { _all: true },
        }),
        prisma.marketplaceUser.groupBy({
          by: ["province"],
          where: sellerWhere,
          _count: { _all: true },
          orderBy: { _count: { province: "desc" } },
          take: 10,
        }),
        prisma.marketplaceUser.findMany({
          where: sellerWhere,
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            province: true,
            district: true,
            sellerStatus: true,
            createdAt: true,
          },
        }),
      ]);
      const statusCounts = new Map(
        statusGroups.map((group) => [
          group.sellerStatus ?? "NOT_REVIEWED",
          group._count._all,
        ]),
      );
      cards = [
        { label: "Sellers in report", value: total, icon: "users", tone: "blue" },
        {
          label: "Approved sellers",
          value: statusCounts.get("APPROVED") ?? 0,
          icon: "check",
          tone: "green",
        },
        {
          label: "Pending sellers",
          value: statusCounts.get("PENDING") ?? 0,
          icon: "clock",
          tone: "yellow",
        },
      ];
      slices = makeSlices(
        [
          ...sellerStatuses.map((status) => ({
            value: status,
            label: humanize(status),
            color: statusColorMap[status] ?? reportColors[0],
          })),
          { value: "NOT_REVIEWED", label: "Not reviewed", color: "#94a3b8" },
        ],
        statusCounts,
      );
      bars = provinceGroups.map((group, index) => ({
        label: group.province ?? "Not provided",
        value: group._count._all,
        color: reportColors[index % reportColors.length],
      }));
      donutTitle = "Seller status";
      donutDescription = "Seller registration status distribution";
      barTitle = "Sellers by province";
      barDescription = "Top provinces by seller registrations";
      rows = records.map((record) => ({
        id: record.id,
        name: record.name,
        detail: [
          record.phone,
          record.email,
          [record.district, record.province].filter(Boolean).join(", "),
        ]
          .filter(Boolean)
          .join(" · "),
        status: humanize(record.sellerStatus),
        date: record.createdAt,
        href: `/admin/sellers/${encodeURIComponent(record.id)}`,
      }));
    } else if (section === "agents") {
      const [total, statusGroups, provinceGroups, records] = await Promise.all([
        prisma.agent.count({ where: agentWhere }),
        prisma.agent.groupBy({
          by: ["status"],
          where: agentWhere,
          _count: { _all: true },
        }),
        prisma.agent.groupBy({
          by: ["province"],
          where: agentWhere,
          _count: { _all: true },
          orderBy: { _count: { province: "desc" } },
          take: 10,
        }),
        prisma.agent.findMany({
          where: agentWhere,
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            province: true,
            district: true,
            status: true,
            createdAt: true,
          },
        }),
      ]);
      const statusCounts = new Map(
        statusGroups.map((group) => [group.status, group._count._all]),
      );
      cards = [
        { label: "Agents in report", value: total, icon: "users", tone: "blue" },
        {
          label: "Approved agents",
          value: statusCounts.get("APPROVED") ?? 0,
          icon: "check",
          tone: "green",
        },
        {
          label: "Pending agents",
          value: statusCounts.get("PENDING") ?? 0,
          icon: "clock",
          tone: "yellow",
        },
      ];
      slices = makeSlices(
        agentStatuses.map((status) => ({
          value: status,
          label: humanize(status),
          color: statusColorMap[status] ?? reportColors[0],
        })),
        statusCounts,
      );
      bars = provinceGroups.map((group, index) => ({
        label: group.province ?? "Not provided",
        value: group._count._all,
        color: reportColors[index % reportColors.length],
      }));
      donutTitle = "Agent status";
      donutDescription = "Agent registration status distribution";
      barTitle = "Agents by province";
      barDescription = "Top provinces by agent registrations";
      rows = records.map((record) => ({
        id: record.id,
        name: record.name,
        detail: [
          record.phone,
          record.email,
          [record.district, record.province].filter(Boolean).join(", "),
        ]
          .filter(Boolean)
          .join(" · "),
        status: humanize(record.status),
        date: record.createdAt,
        href: `/admin/agents/${encodeURIComponent(record.id)}`,
      }));
    } else if (section === "customers") {
      const [total, activityGroups, provinceGroups, records] = await Promise.all([
        prisma.marketplaceUser.count({ where: customerWhere }),
        prisma.marketplaceUser.groupBy({
          by: ["isActive"],
          where: customerWhere,
          _count: { _all: true },
        }),
        prisma.marketplaceUser.groupBy({
          by: ["province"],
          where: customerWhere,
          _count: { _all: true },
          orderBy: { _count: { province: "desc" } },
          take: 10,
        }),
        prisma.marketplaceUser.findMany({
          where: customerWhere,
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            province: true,
            district: true,
            isActive: true,
            createdAt: true,
          },
        }),
      ]);
      const activeCount =
        activityGroups.find((group) => group.isActive)?._count._all ?? 0;
      const inactiveCount =
        activityGroups.find((group) => !group.isActive)?._count._all ?? 0;
      cards = [
        { label: "Customers in report", value: total, icon: "users", tone: "blue" },
        { label: "Active customers", value: activeCount, icon: "check", tone: "green" },
        {
          label: "Inactive customers",
          value: inactiveCount,
          icon: "clock",
          tone: "yellow",
        },
      ];
      slices = [
        { label: "Active", count: activeCount, color: "#80c813" },
        { label: "Inactive", count: inactiveCount, color: "#94a3b8" },
      ];
      bars = provinceGroups.map((group, index) => ({
        label: group.province ?? "Not provided",
        value: group._count._all,
        color: reportColors[index % reportColors.length],
      }));
      donutTitle = "Customer account activity";
      donutDescription = "Active and inactive accounts in the selected period";
      barTitle = "Customers by province";
      barDescription = "Top provinces by customer registrations";
      rows = records.map((record) => ({
        id: record.id,
        name: record.name,
        detail: [
          record.phone,
          record.email,
          [record.district, record.province].filter(Boolean).join(", "),
        ]
          .filter(Boolean)
          .join(" · "),
        status: record.isActive ? "Active" : "Inactive",
        date: record.createdAt,
        href: `/admin/customers/${encodeURIComponent(record.id)}`,
      }));
    } else if (section === "sales" || section === "rentals") {
      const [total, statusGroups, completed, categoryCounts, records] =
        await Promise.all([
          prisma.propertyTransaction.count({ where: transactionWhere }),
          prisma.propertyTransaction.groupBy({
            by: ["status"],
            where: transactionWhere,
            _count: { _all: true },
          }),
          prisma.propertyTransaction.aggregate({
            where: { ...transactionWhere, status: "COMPLETED" },
            _sum: { amount: true },
          }),
          Promise.all(
            listingCategories.map((entry) =>
              listingCategory && listingCategory !== entry.value
                ? Promise.resolve(0)
                : prisma.propertyTransaction.count({
                    where: listingCategory
                      ? transactionWhere
                      : { ...transactionWhere, listing: { category: entry.value } },
                  }),
            ),
          ),
          prisma.propertyTransaction.findMany({
            where: transactionWhere,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              amount: true,
              transactionType: true,
              status: true,
              createdAt: true,
              listing: {
                select: { id: true, title: true, category: true, location: true },
              },
              seller: { select: { name: true } },
              agent: { select: { name: true } },
              customer: { select: { name: true } },
            },
          }),
        ]);
      const statusCounts = new Map(
        statusGroups.map((group) => [group.status, group._count._all]),
      );
      cards = [
        {
          label: `${section === "sales" ? "Sales" : "Rentals"} in report`,
          value: total,
          icon: "home",
          tone: "blue",
        },
        {
          label: "Completed value",
          value: formatRwf(completed._sum.amount),
          icon: "check",
          tone: "green",
        },
      ];
      slices = makeSlices(
        [
          { value: "PENDING", label: "Pending", color: "#f2cb19" },
          { value: "COMPLETED", label: "Completed", color: "#80c813" },
          { value: "FAILED", label: "Failed", color: "#ef4444" },
          { value: "CANCELLED", label: "Cancelled", color: "#94a3b8" },
        ],
        statusCounts,
      );
      bars = listingCategories.map((entry, index) => ({
        label: entry.label,
        value: categoryCounts[index] ?? 0,
        color: reportColors[index % reportColors.length],
      }));
      donutTitle = `${section === "sales" ? "Sales" : "Rentals"} status`;
      donutDescription = "Property transactions grouped by completion status";
      barTitle = "Transactions by property category";
      barDescription = "Sale and rental records grouped by listing category";
      rows = records.map((record) => ({
        id: record.id,
        name: record.listing.title,
        detail: [
          formatRwf(record.amount),
          humanize(record.listing.category),
          record.listing.location,
          record.seller?.name,
          record.agent?.name,
          record.customer?.name,
        ]
          .filter(Boolean)
          .join(" · "),
        status: humanize(record.status),
        date: record.createdAt,
        href: `/admin/transactions/${encodeURIComponent(record.id)}`,
      }));
    } else if (section === "payments") {
      const [total, statusGroups, purposeGroups, completed, records] =
        await Promise.all([
          prisma.payment.count({ where: paymentWhere }),
          prisma.payment.groupBy({
            by: ["status"],
            where: paymentWhere,
            _count: { _all: true },
          }),
          prisma.payment.groupBy({
            by: ["purpose"],
            where: paymentWhere,
            _count: { _all: true },
          }),
          prisma.payment.aggregate({
            where: { ...paymentWhere, status: "COMPLETED" },
            _sum: { amount: true },
          }),
          prisma.payment.findMany({
            where: paymentWhere,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              amount: true,
              currency: true,
              purpose: true,
              method: true,
              status: true,
              reference: true,
              createdAt: true,
              payer: { select: { name: true } },
              listing: { select: { id: true, title: true, location: true } },
              transaction: {
                select: {
                  id: true,
                  listing: { select: { id: true, title: true, location: true } },
                },
              },
            },
          }),
        ]);
      const statusCounts = new Map(
        statusGroups.map((group) => [group.status, group._count._all]),
      );
      const purposeCounts = new Map(
        purposeGroups.map((group) => [group.purpose, group._count._all]),
      );
      cards = [
        { label: "Payment records", value: total, icon: "home", tone: "blue" },
        {
          label: "Completed amount",
          value: formatRwf(completed._sum.amount),
          icon: "check",
          tone: "green",
        },
        {
          label: "Pending records",
          value: statusCounts.get("PENDING") ?? 0,
          icon: "clock",
          tone: "yellow",
        },
      ];
      slices = makeSlices(
        paymentStatuses.map((status) => ({
          value: status,
          label: humanize(status),
          color: statusColorMap[status] ?? reportColors[0],
        })),
        statusCounts,
      );
      const purposes = [
        { value: "LISTING_SALE_FEE", label: "Sale fee" },
        { value: "LISTING_RENTAL_FEE", label: "Rental fee" },
        { value: "PROPERTY_TRANSACTION", label: "Transaction" },
        { value: "OTHER", label: "Other" },
      ] as const;
      bars = purposes.map((entry, index) => ({
        label: entry.label,
        value: purposeCounts.get(entry.value) ?? 0,
        color: reportColors[index % reportColors.length],
      }));
      donutTitle = "Payment status";
      donutDescription = "Payments grouped by verification status";
      barTitle = "Payments by purpose";
      barDescription = "Payment record counts grouped by payment purpose";
      rows = records.map((record) => {
        const listing = record.listing ?? record.transaction?.listing;
        return {
          id: record.id,
          name: `${record.currency} ${Number(record.amount).toLocaleString("en-RW")}`,
          detail: [
            humanize(record.purpose),
            humanize(record.method),
            record.payer?.name,
            listing?.title,
            listing?.location,
            record.reference,
          ]
            .filter(Boolean)
            .join(" · "),
          status: humanize(record.status),
          date: record.createdAt,
          href: `/admin/payments/${encodeURIComponent(record.id)}`,
        };
      });
    } else if (section === "commission") {
      const [total, statusGroups, records] = await Promise.all([
        prisma.agentCommission.aggregate({
          where: commissionWhere,
          _count: { _all: true },
          _sum: { amount: true },
        }),
        prisma.agentCommission.groupBy({
          by: ["status"],
          where: commissionWhere,
          _count: { _all: true },
          _sum: { amount: true },
        }),
        prisma.agentCommission.findMany({
          where: commissionWhere,
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            transactionId: true,
            amount: true,
            rate: true,
            basis: true,
            status: true,
            createdAt: true,
            agent: { select: { name: true } },
            transaction: {
              select: {
                transactionType: true,
                listing: { select: { title: true, location: true } },
              },
            },
          },
        }),
      ]);
      const statusCounts = new Map(
        statusGroups.map((group) => [group.status, group._count._all]),
      );
      cards = [
        {
          label: "Commission records",
          value: total._count._all,
          icon: "agent",
          tone: "blue",
        },
        {
          label: "Commission value",
          value: formatRwf(total._sum.amount),
          icon: "home",
          tone: "violet",
        },
        {
          label: "Paid to agents",
          value: formatRwf(
            statusGroups.find((group) => group.status === "PAID")?._sum.amount,
          ),
          icon: "check",
          tone: "green",
        },
      ];
      slices = makeSlices(
        commissionStatuses.map((status) => ({
          value: status,
          label: humanize(status),
          color: statusColorMap[status] ?? reportColors[0],
        })),
        statusCounts,
      );
      bars = commissionStatuses.map((status, index) => ({
        label: humanize(status),
        value: Number(
          statusGroups.find((group) => group.status === status)?._sum.amount ??
            0,
        ),
        color: reportColors[index % reportColors.length],
      }));
      donutTitle = "Commission status";
      donutDescription = "Agent commissions grouped by payout status";
      barTitle = "Commission value by status";
      barDescription = "Total commission amounts grouped by status · RWF";
      rows = records.map((record) => ({
        id: record.transactionId,
        name: record.agent.name,
        detail: [
          record.transaction.listing.title,
          humanize(record.transaction.transactionType),
          formatRwf(record.amount),
          `${record.rate}%`,
          humanize(record.basis),
        ].join(" · "),
        status: humanize(record.status),
        date: record.createdAt,
        href: `/admin/transactions/${encodeURIComponent(record.transactionId)}`,
      }));
    }
  }

  const currentCategoryLabel =
    options.find((option) => option.value === category)?.label ?? "All categories";
  const dateFromValue = fromDate.toISOString().slice(0, 10);
  const dateToValue = toDate.toISOString().slice(0, 10);
  const publicPath = dateQueryString({
    section,
    from: dateFromValue,
    to: dateToValue,
    category,
    province,
    district,
  });
  const pdfFields = [
    { label: "Report", value: sectionTitles[section] },
    { label: "Generated", value: formatDate(now) },
    { label: "Date range", value: `${dateFromValue} through ${dateToValue}` },
    { label: "Category", value: currentCategoryLabel },
    { label: "Province", value: province || "All provinces" },
    { label: "District", value: district || "All districts" },
    ...cards.map((card) => ({
      label: card.label,
      value: String(card.value),
    })),
    {
      label: "Report rows",
      value: rows
        .map(
          (row) =>
            `${row.name} · ${row.detail} · ${row.status} · ${formatDate(row.date)}`,
        )
        .join("\n") || "No records for the selected filters.",
    },
  ];

  return (
    <AdminShell
      active="reports"
      currentSubsection={section}
      adminName={adminName}
      breadcrumb="ILS Admin / Reports & Analytics"
      title="Reports & Analytics"
    >
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">
          {sectionTitles[section]}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          {reportDescription}
        </p>
      </div>

      <ReportFilters
        category={category}
        district={district}
        from={searchParams.from ?? dateFromValue}
        options={options}
        province={province}
        section={section}
        to={searchParams.to ?? dateToValue}
      />
      {dateError || categoryError ? (
        <p
          aria-live="polite"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          {dateError
            ? "Choose a valid date range where the start date is not after the end date."
            : "Choose a category available for this report."}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <AdminStatCard {...card} key={card.label} />
        ))}
      </div>

      {!filterError ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          {slices.length ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">{donutTitle}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {donutDescription}
                </p>
              </div>
              <AdminDonutChart centerLabel="records" slices={slices} />
            </section>
          ) : null}
          {bars.length ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">{barTitle}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {barDescription}
                </p>
              </div>
              <AdminBarChart items={bars} />
            </section>
          ) : null}
        </div>
      ) : null}

      {!filterError &&
      (additionalDonutCharts.length > 0 ||
        additionalBarCharts.length > 0 ||
        additionalGroupedCharts.length > 0) ? (
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          {additionalDonutCharts.map((chart) => (
            <section
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              key={chart.title}
            >
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  {chart.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {chart.description}
                </p>
              </div>
              <AdminDonutChart centerLabel="records" slices={chart.slices} />
            </section>
          ))}
          {additionalBarCharts.map((chart) => (
            <section
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              key={chart.title}
            >
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  {chart.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {chart.description}
                </p>
              </div>
              <AdminBarChart items={chart.items} />
            </section>
          ))}
          {additionalGroupedCharts.map((chart) => (
            <section
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2"
              key={chart.title}
            >
              <div className="mb-5">
                <h3 className="text-base font-bold text-slate-900">
                  {chart.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {chart.description}
                </p>
              </div>
              <AdminGroupedBarChart
                items={chart.items}
                series={chart.series}
              />
            </section>
          ))}
        </div>
      ) : null}

      <section className="mt-6">
        <ReportTable rows={rows} />
      </section>

      {!filterError ? (
        <RecordPdfActions
          fields={pdfFields}
          publicPath={publicPath}
          recordId={`report-${section}-${dateFromValue}-${dateToValue}`}
          recordType="Analytics Report"
          title={sectionTitles[section]}
        />
      ) : null}
    </AdminShell>
  );
}
