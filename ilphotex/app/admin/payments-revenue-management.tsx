import AdminShell from "./admin-shell";
import AdminStatCard from "./admin-stat-card";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminLineChart,
  type DonutSlice,
} from "./admin-charts";
import AgentCommissionActions from "./agents/agent-commission-actions";
import ManualPaymentForm from "./manual-payment-form";
import ManualTransactionForm from "./manual-transaction-form";
import PaymentStatusControl from "./payment-status-control";
import TransactionStatusControl from "./transaction-status-control";
import ViewRecordLink from "./view-record-link";
import {
  decryptPaymentReceivingAccounts,
  getPaymentAccountEncryptionKey,
  type PaymentReceivingAccount,
} from "@/lib/payment-settings";
import { getPrisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { ReactNode } from "react";

type PaymentSection =
  | "overview"
  | "all"
  | "fees"
  | "platform"
  | "commission"
  | "transactions"
  | "pending"
  | "failed"
  | "refunds"
  | "revenue";

type SearchParams = {
  from?: string;
  q?: string;
  section?: string;
  to?: string;
};

type PaymentsRevenueManagementProps = {
  adminName: string;
  searchParams: SearchParams;
};

type MonthlyTotal = {
  month: Date;
  total: { toString(): string } | number | null;
};

type PaymentTableRow = {
  id: string;
  kind: "payment" | "transaction" | "commission";
  name: string;
  detail: string;
  status: string;
  updatedAt: Date;
  href: string;
  paymentStatus?: string;
  transactionStatus?: string;
  commissionId?: string;
};

const paymentSections = [
  "overview",
  "all",
  "fees",
  "platform",
  "commission",
  "transactions",
  "pending",
  "failed",
  "refunds",
  "revenue",
] as const satisfies readonly PaymentSection[];

const sectionTitles: Record<PaymentSection, string> = {
  overview: "Payments Overview",
  all: "All Payments",
  fees: "Seller Listing Fees",
  platform: "Platform Fees",
  commission: "Agent Commission",
  transactions: "Completed Transactions",
  pending: "Pending Payments",
  failed: "Failed Payments",
  refunds: "Refunds",
  revenue: "Revenue Reports",
};

const paymentStatuses = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;
const paymentStatusLabels: Record<(typeof paymentStatuses)[number], string> = {
  PENDING: "Pending",
  COMPLETED: "Completed",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};
const paymentStatusColors: Record<(typeof paymentStatuses)[number], string> = {
  PENDING: "#f2cb19",
  COMPLETED: "#80c813",
  FAILED: "#ef4444",
  REFUNDED: "#8b5cf6",
};
const paymentPurposes = [
  "LISTING_SALE_FEE",
  "LISTING_RENTAL_FEE",
  "PROPERTY_TRANSACTION",
  "OTHER",
] as const;
const paymentPurposeLabels: Record<(typeof paymentPurposes)[number], string> = {
  LISTING_SALE_FEE: "Sale listing fee",
  LISTING_RENTAL_FEE: "Rental listing fee",
  PROPERTY_TRANSACTION: "Property transaction",
  OTHER: "Other",
};
const paymentMethods = [
  "MANUAL_CASH",
  "BANK_TRANSFER",
  "MOBILE_MONEY",
  "OTHER",
] as const;
const paymentMethodLabels: Record<(typeof paymentMethods)[number], string> = {
  MANUAL_CASH: "Cash",
  BANK_TRANSFER: "Bank transfer",
  MOBILE_MONEY: "Mobile money",
  OTHER: "Other",
};
const transactionStatuses = ["COMPLETED", "PENDING", "FAILED", "CANCELLED"] as const;
const commissionStatuses = ["PENDING", "APPROVED", "PAID", "VOID"] as const;
const commissionStatusColors: Record<(typeof commissionStatuses)[number], string> = {
  PENDING: "#f2cb19",
  APPROVED: "#1768ac",
  PAID: "#80c813",
  VOID: "#94a3b8",
};

function isPaymentSection(value: string | undefined): value is PaymentSection {
  return paymentSections.some((section) => section === value);
}

function parseDateInput(value: string | undefined) {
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
  return value
    ? new Intl.DateTimeFormat("en-RW", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Kigali",
      }).format(value)
    : "—";
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function monthBuckets(start: Date, end: Date) {
  const months: { key: string; label: string }[] = [];
  let cursor = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1),
  );
  const formatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    year: start.getUTCFullYear() === end.getUTCFullYear() ? undefined : "2-digit",
    timeZone: "UTC",
  });
  while (cursor < end) {
    months.push({
      key: cursor.toISOString().slice(0, 7),
      label: formatter.format(cursor),
    });
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1),
    );
  }
  return months;
}

function ChartCard({
  title,
  description,
  children,
  wide = false,
}: {
  title: string;
  description: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 ${
        wide ? "xl:col-span-2" : ""
      }`}
    >
      <div className="mb-5">
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
      </div>
      {children}
    </section>
  );
}

function DateRangeFilter({
  from,
  to,
  query,
}: {
  from: string;
  to: string;
  query: string;
}) {
  return (
    <form
      action=""
      className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      method="get"
    >
      <input name="section" type="hidden" value="revenue" />
      {query ? <input name="q" type="hidden" value={query} /> : null}
      <label className="text-xs font-semibold text-slate-600">
        From
        <input
          className="mt-1 block h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={from}
          name="from"
          type="date"
        />
      </label>
      <label className="text-xs font-semibold text-slate-600">
        To
        <input
          className="mt-1 block h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          defaultValue={to}
          name="to"
          type="date"
        />
      </label>
      <button
        className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
        type="submit"
      >
        Apply dates
      </button>
    </form>
  );
}

function PaymentSearch({
  query,
  section,
  from,
  to,
}: {
  query: string;
  section: PaymentSection;
  from: string;
  to: string;
}) {
  return (
    <form action="" className="mb-5 flex flex-wrap gap-2" method="get">
      <input name="section" type="hidden" value={section} />
      {section === "revenue" ? (
        <>
          <input name="from" type="hidden" value={from} />
          <input name="to" type="hidden" value={to} />
        </>
      ) : null}
      <label className="sr-only" htmlFor="payments-search">
        Search payment records
      </label>
      <input
        className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm"
        defaultValue={query}
        id="payments-search"
        maxLength={100}
        name="q"
        placeholder="Search reference, payer, or listing"
        type="search"
      />
      <button
        className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
        type="submit"
      >
        Search
      </button>
    </form>
  );
}

function statusStyle(status: string) {
  if (status === "COMPLETED" || status === "PAID") {
    return "bg-emerald-50 text-emerald-800";
  }
  if (status === "PENDING" || status === "APPROVED") {
    return "bg-amber-50 text-amber-800";
  }
  if (status === "FAILED" || status === "VOID") {
    return "bg-red-50 text-red-700";
  }
  if (status === "REFUNDED") return "bg-violet-50 text-violet-800";
  return "bg-slate-100 text-slate-700";
}

function RecordTable({
  title,
  rows,
}: {
  title: string;
  rows: PaymentTableRow[];
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <h3 className="text-base font-bold text-slate-900">{title}</h3>
        <span className="text-sm text-slate-500">
          {rows.length.toLocaleString()} records
        </span>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="admin-data-table w-full min-w-[820px] text-left">
            <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
              <tr>
                <th className="px-4 py-3">Record</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr className="align-top hover:bg-blue-50/40" key={`${row.kind}-${row.id}`}>
                  <td className="px-4 py-3">
                    <span className="block max-w-[280px] truncate text-sm font-semibold text-slate-800">
                      {row.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {row.id}
                    </span>
                  </td>
                  <td className="max-w-[360px] px-4 py-3 text-sm text-slate-600">
                    {row.detail}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(row.status)}`}
                    >
                      {humanize(row.status)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                    {formatDate(row.updatedAt)}
                  </td>
                  <td className="min-w-52 px-4 py-3">
                    <ViewRecordLink
                      href={row.href}
                      label={row.kind === "commission" ? "transaction" : row.kind}
                    />
                    {row.kind === "payment" && row.paymentStatus ? (
                      <PaymentStatusControl
                        paymentId={row.id}
                        status={row.paymentStatus}
                      />
                    ) : null}
                    {row.kind === "transaction" && row.transactionStatus ? (
                      <TransactionStatusControl
                        status={row.transactionStatus}
                        transactionId={row.id}
                      />
                    ) : null}
                    {row.kind === "commission" && row.commissionId ? (
                      <AgentCommissionActions
                        commissionId={row.commissionId}
                        status={row.status}
                      />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-12 text-center text-sm text-slate-500">
          No records match this view.
        </p>
      )}
    </section>
  );
}

export default async function PaymentsRevenueManagement({
  adminName,
  searchParams,
}: PaymentsRevenueManagementProps) {
  const section = isPaymentSection(searchParams.section)
    ? searchParams.section
    : "all";
  const query = searchParams.q?.trim().slice(0, 100) ?? "";
  const now = new Date();
  const defaultFrom = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29),
  );
  const defaultTo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const parsedFrom = parseDateInput(searchParams.from);
  const parsedTo = parseDateInput(searchParams.to);
  const dateError =
    section === "revenue" &&
    ((searchParams.from !== undefined && !parsedFrom) ||
      (searchParams.to !== undefined && !parsedTo) ||
      Boolean(parsedFrom && parsedTo && parsedFrom > parsedTo));
  const fromDate = parsedFrom ?? defaultFrom;
  const toDate = parsedTo ?? defaultTo;
  const reportRange = dateError
    ? { gte: now, lt: now }
    : {
        gte: fromDate,
        lt: new Date(toDate.getTime() + 24 * 60 * 60 * 1000),
      };
  const chartStartDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
  );
  const chartEndDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );
  const trendsRange =
    section === "overview"
      ? { gte: chartStartDate, lt: chartEndDate }
      : section === "revenue" && !dateError
        ? reportRange
        : undefined;
  const summaryDateRange = section === "revenue" ? reportRange : undefined;
  const prisma = getPrisma();
  const [
    paymentMethodSetting,
    receivingInstructionsSetting,
    encryptedAccountsSetting,
  ] = await Promise.all([
    prisma.systemSetting.findUnique({
      where: { key: "enabled_payment_methods" },
      select: { value: true },
    }),
    prisma.systemSetting.findUnique({
      where: { key: "payment_receiving_instructions" },
      select: { value: true },
    }),
    prisma.systemSetting.findUnique({
      where: { key: "payment_receiving_accounts_encrypted" },
      select: { value: true },
    }),
  ]);
  const enabledPaymentMethods = (
    paymentMethodSetting?.value ??
    "MANUAL_CASH,BANK_TRANSFER,MOBILE_MONEY,OTHER"
  )
    .split(",")
    .map((method) => method.trim())
    .filter((method) =>
      ["MANUAL_CASH", "BANK_TRANSFER", "MOBILE_MONEY", "OTHER"].includes(method),
    );
  const receivingAccounts: PaymentReceivingAccount[] = [];
  let receivingAccountsWarning = "";
  if (encryptedAccountsSetting?.value) {
    if (!getPaymentAccountEncryptionKey()) {
      receivingAccountsWarning =
        "Receiving account details are encrypted. Restore PAYMENT_ACCOUNT_ENCRYPTION_KEY to view them.";
    } else {
      try {
        receivingAccounts.push(
          ...decryptPaymentReceivingAccounts(encryptedAccountsSetting.value),
        );
      } catch {
        receivingAccountsWarning =
          "Receiving account details could not be decrypted. Restore the original encryption key.";
      }
    }
  }
  const searchContains = { contains: query, mode: "insensitive" as const };
  const paymentWhere: Prisma.PaymentWhereInput = {
    ...(section === "fees"
      ? { purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] } }
      : {}),
    ...(section === "pending" ? { status: "PENDING" } : {}),
    ...(section === "failed" ? { status: "FAILED" } : {}),
    ...(section === "refunds" ? { status: "REFUNDED" } : {}),
    ...(section === "revenue" ? { createdAt: reportRange } : {}),
    ...(query
      ? {
          OR: [
            { id: searchContains },
            { reference: searchContains },
            { notes: searchContains },
            { payer: { name: searchContains } },
            { listing: { title: searchContains } },
            { transaction: { listing: { title: searchContains } } },
          ],
        }
      : {}),
  };
  const transactionWhere: Prisma.PropertyTransactionWhereInput = {
    ...(section === "platform" || section === "transactions"
      ? { status: "COMPLETED" }
      : {}),
    ...(section === "revenue" ? { createdAt: reportRange } : {}),
    ...(query
      ? {
          OR: [
            { id: searchContains },
            { listing: { title: searchContains } },
            { seller: { name: searchContains } },
            { agent: { name: searchContains } },
          ],
        }
      : {}),
  };
  const commissionWhere: Prisma.AgentCommissionWhereInput = {
    ...(query
      ? {
          OR: [
            { agent: { name: searchContains } },
            { transaction: { listing: { title: searchContains } } },
          ],
        }
      : {}),
  };
  const summaryPaymentWhere = summaryDateRange
    ? { createdAt: summaryDateRange }
    : undefined;
  const summaryTransactionWhere = summaryDateRange
    ? { createdAt: summaryDateRange }
    : undefined;
  const summaryCommissionWhere = summaryDateRange
    ? { createdAt: summaryDateRange }
    : undefined;
  const showPayments = [
    "overview",
    "all",
    "fees",
    "pending",
    "failed",
    "refunds",
    "revenue",
  ].includes(section);
  const showTransactions = [
    "overview",
    "all",
    "platform",
    "transactions",
    "revenue",
  ].includes(section);
  const showAnalytics = section === "overview" || section === "revenue";
  const trendFrom = trendsRange?.gte ?? chartStartDate;
  const trendTo = trendsRange?.lt ?? chartEndDate;

  const [
    paymentStatusGroups,
    paymentPurposeGroups,
    paymentMethodGroups,
    listingFeeGroups,
    transactionStatusGroups,
    commissionStatusGroups,
    completedPaymentTotals,
    platformFeeTotals,
    paidCommissionTotals,
    completedTransactionTotals,
    refundedPaymentTotals,
    payments,
    transactions,
    commissions,
    settings,
    monthlyPaymentTotals,
    monthlyPlatformFeeTotals,
    monthlyCommissionTotals,
  ] = await Promise.all([
    prisma.payment.groupBy({
      by: ["status"],
      where: summaryPaymentWhere,
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({
      by: ["purpose"],
      where: {
        status: "COMPLETED",
        ...(trendsRange ? { paidAt: trendsRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.groupBy({
      by: ["method"],
      where: {
        status: "COMPLETED",
        ...(trendsRange ? { paidAt: trendsRange } : {}),
      },
      _count: { _all: true },
    }),
    prisma.payment.groupBy({
      by: ["purpose", "status"],
      where: {
        purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
        ...(section === "revenue" ? { paidAt: reportRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.propertyTransaction.groupBy({
      by: ["status"],
      where: summaryTransactionWhere,
      _count: { _all: true },
      _sum: { amount: true, platformFee: true },
    }),
    prisma.agentCommission.groupBy({
      by: ["status"],
      where: summaryCommissionWhere,
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        status: "COMPLETED",
        ...(section === "revenue" ? { paidAt: reportRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.propertyTransaction.aggregate({
      where: {
        status: "COMPLETED",
        ...(section === "revenue" ? { completedAt: reportRange } : {}),
      },
      _count: { _all: true },
      _sum: { platformFee: true },
    }),
    prisma.agentCommission.aggregate({
      where: {
        status: "PAID",
        ...(section === "revenue" ? { paidAt: reportRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.propertyTransaction.aggregate({
      where: {
        status: "COMPLETED",
        ...(section === "revenue" ? { completedAt: reportRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        status: "REFUNDED",
        ...(section === "revenue" ? { updatedAt: reportRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    showPayments && !(section === "revenue" && dateError)
      ? prisma.payment.findMany({
          where: paymentWhere,
          orderBy: { createdAt: "desc" },
          take: section === "overview" ? 8 : 50,
          select: {
            id: true,
            amount: true,
            currency: true,
            purpose: true,
            method: true,
            status: true,
            reference: true,
            createdAt: true,
            paidAt: true,
            updatedAt: true,
            payer: { select: { name: true } },
            listing: { select: { title: true } },
            transaction: { select: { listing: { select: { title: true } } } },
          },
        })
      : Promise.resolve([]),
    showTransactions && !(section === "revenue" && dateError)
      ? prisma.propertyTransaction.findMany({
          where: transactionWhere,
          orderBy: { createdAt: "desc" },
          take: section === "overview" ? 8 : 50,
          select: {
            id: true,
            amount: true,
            transactionType: true,
            status: true,
            platformFeeRate: true,
            platformFee: true,
            createdAt: true,
            completedAt: true,
            updatedAt: true,
            listing: { select: { title: true } },
          },
        })
      : Promise.resolve([]),
    section === "commission"
      ? prisma.agentCommission.findMany({
          where: commissionWhere,
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            transactionId: true,
            amount: true,
            rate: true,
            basis: true,
            status: true,
            paymentNote: true,
            paidAt: true,
            createdAt: true,
            updatedAt: true,
            agent: { select: { name: true } },
            transaction: {
              select: {
                amount: true,
                transactionType: true,
                listing: { select: { title: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            "platform_fee_rate",
            "listing_sale_fee_rwf",
            "listing_rental_fee_rwf",
            "agent_commission_rate",
            "agent_commission_basis",
          ],
        },
      },
      select: { key: true, value: true },
    }),
    showAnalytics && !dateError
      ? prisma.$queryRaw<MonthlyTotal[]>`
          SELECT date_trunc('month', "paidAt") AS "month", SUM("amount") AS "total"
          FROM "Payment"
          WHERE "status" = 'COMPLETED'
            AND "paidAt" >= ${trendFrom}
            AND "paidAt" < ${trendTo}
          GROUP BY date_trunc('month', "paidAt")
          ORDER BY "month" ASC
        `
      : Promise.resolve([] as MonthlyTotal[]),
    showAnalytics && !dateError
      ? prisma.$queryRaw<MonthlyTotal[]>`
          SELECT date_trunc('month', "completedAt") AS "month", SUM("platformFee") AS "total"
          FROM "PropertyTransaction"
          WHERE "status" = 'COMPLETED'
            AND "completedAt" >= ${trendFrom}
            AND "completedAt" < ${trendTo}
          GROUP BY date_trunc('month', "completedAt")
          ORDER BY "month" ASC
        `
      : Promise.resolve([] as MonthlyTotal[]),
    showAnalytics && !dateError
      ? prisma.$queryRaw<MonthlyTotal[]>`
          SELECT date_trunc('month', "paidAt") AS "month", SUM("amount") AS "total"
          FROM "AgentCommission"
          WHERE "status" = 'PAID'
            AND "paidAt" >= ${trendFrom}
            AND "paidAt" < ${trendTo}
          GROUP BY date_trunc('month', "paidAt")
          ORDER BY "month" ASC
        `
      : Promise.resolve([] as MonthlyTotal[]),
  ]);

  const paymentCount = paymentStatusGroups.reduce(
    (total, group) => total + group._count._all,
    0,
  );
  const pendingPaymentGroup = paymentStatusGroups.find(
    (group) => group.status === "PENDING",
  );
  const settingMap = new Map(settings.map(({ key, value }) => [key, value]));
  const platformFeeRate = settingMap.get("platform_fee_rate") ?? "2.5";
  const saleListingFee = settingMap.get("listing_sale_fee_rwf") ?? "500";
  const rentalListingFee = settingMap.get("listing_rental_fee_rwf") ?? "300";
  const commissionRate = settingMap.get("agent_commission_rate") ?? "0.2";
  const commissionBasis =
    settingMap.get("agent_commission_basis") ?? "sale_or_full_rent_contract";

  const paymentStatusSlices: DonutSlice[] = paymentStatuses.map((status) => ({
    label: paymentStatusLabels[status],
    count:
      paymentStatusGroups.find((group) => group.status === status)?._count
        ._all ?? 0,
    color: paymentStatusColors[status],
  }));
  const paymentPurposeSlices: DonutSlice[] = paymentPurposes.map((purpose) => ({
    label: paymentPurposeLabels[purpose],
    count:
      paymentPurposeGroups.find((group) => group.purpose === purpose)?._count
        ._all ?? 0,
    color:
      purpose === "LISTING_SALE_FEE"
        ? "#1768ac"
        : purpose === "LISTING_RENTAL_FEE"
          ? "#16a34a"
          : purpose === "PROPERTY_TRANSACTION"
            ? "#8b5cf6"
            : "#94a3b8",
  }));
  const paymentMethodBars = paymentMethods.map((method, index) => ({
    label: paymentMethodLabels[method],
    value:
      paymentMethodGroups.find((group) => group.method === method)?._count
        ._all ?? 0,
    color: ["#1768ac", "#16a34a", "#8b5cf6", "#94a3b8"][index] ?? "#94a3b8",
  }));
  const transactionStatusSlices: DonutSlice[] = transactionStatuses.map(
    (status) => ({
      label: humanize(status),
      count:
        transactionStatusGroups.find((group) => group.status === status)?._count
          ._all ?? 0,
      color:
        status === "COMPLETED"
          ? "#80c813"
          : status === "PENDING"
            ? "#f2cb19"
            : status === "FAILED"
              ? "#ef4444"
              : "#94a3b8",
    }),
  );
  const commissionStatusSlices: DonutSlice[] = commissionStatuses.map(
    (status) => ({
      label: humanize(status),
      count:
        commissionStatusGroups.find((group) => group.status === status)?._count
          ._all ?? 0,
      color: commissionStatusColors[status],
    }),
  );
  const feeGroups = listingFeeGroups.filter((group) => group.status === "COMPLETED");
  const completedListingFeeAmount = feeGroups.reduce(
    (total, group) => total + Number(group._sum.amount ?? 0),
    0,
  );
  const monthStart = trendsRange?.gte ?? chartStartDate;
  const monthEnd = trendsRange?.lt ?? chartEndDate;
  const months = showAnalytics && !dateError ? monthBuckets(monthStart, monthEnd) : [];
  const monthValues = (records: MonthlyTotal[]) =>
    new Map(
      records.map((record) => [
        record.month.toISOString().slice(0, 7),
        Number(record.total ?? 0),
      ]),
    );
  const paymentRevenueByMonth = monthValues(monthlyPaymentTotals);
  const platformFeeByMonth = monthValues(monthlyPlatformFeeTotals);
  const commissionPaidByMonth = monthValues(monthlyCommissionTotals);
  const monthlyPaymentItems = months.map((month) => ({
    label: month.label,
    value: paymentRevenueByMonth.get(month.key) ?? 0,
  }));
  const monthlyPlatformFeeItems = months.map((month) => ({
    label: month.label,
    value: platformFeeByMonth.get(month.key) ?? 0,
  }));
  const monthlyCommissionItems = months.map((month) => ({
    label: month.label,
    value: commissionPaidByMonth.get(month.key) ?? 0,
  }));

  const paymentRows: PaymentTableRow[] = payments.map((payment) => ({
    id: payment.id,
    kind: "payment",
    name: `${payment.currency} ${new Intl.NumberFormat("en-RW", {
      maximumFractionDigits: 2,
    }).format(Number(payment.amount))}`,
    detail: [
      paymentPurposeLabels[payment.purpose],
      paymentMethodLabels[payment.method],
      payment.payer?.name,
      payment.listing?.title ?? payment.transaction?.listing.title,
      payment.reference,
    ]
      .filter(Boolean)
      .join(" · "),
    status: payment.status,
    updatedAt:
      payment.status === "PENDING"
        ? payment.createdAt
        : payment.status === "COMPLETED"
          ? payment.paidAt ?? payment.updatedAt
          : payment.updatedAt,
    href: `/admin/payments/${encodeURIComponent(payment.id)}`,
    paymentStatus: payment.status,
  }));
  const transactionRows: PaymentTableRow[] = transactions.map((transaction) => ({
    id: transaction.id,
    kind: "transaction",
    name: transaction.listing.title,
    detail: [
      humanize(transaction.transactionType),
      `Amount ${formatRwf(transaction.amount)}`,
      `Platform fee ${formatRwf(transaction.platformFee)}`,
      `Rate ${transaction.platformFeeRate}%`,
    ].join(" · "),
    status: transaction.status,
    updatedAt:
      transaction.status === "PENDING"
        ? transaction.createdAt
        : transaction.status === "COMPLETED"
          ? transaction.completedAt ?? transaction.updatedAt
          : transaction.updatedAt,
    href: `/admin/transactions/${encodeURIComponent(transaction.id)}`,
    transactionStatus: transaction.status,
  }));
  const commissionRows: PaymentTableRow[] = commissions.map((commission) => ({
    id: commission.transactionId,
    kind: "commission",
    name: `${commission.agent.name} · ${formatRwf(commission.amount)}`,
    detail: [
      commission.transaction.listing.title,
      humanize(commission.transaction.transactionType),
      `${commission.rate}%`,
      humanize(commission.basis),
      commission.paymentNote,
    ]
      .filter(Boolean)
      .join(" · "),
    status: commission.status,
    updatedAt:
      commission.status === "PENDING"
        ? commission.createdAt
        : commission.paidAt ?? commission.updatedAt,
    href: `/admin/transactions/${encodeURIComponent(commission.transactionId)}`,
    commissionId: commission.id,
  }));

  const summaryCards = [
    {
      label: "Payment records",
      value: paymentCount,
      icon: "home" as const,
      tone: "blue" as const,
    },
    {
      label: "Payments received",
      value: formatRwf(completedPaymentTotals._sum.amount),
      icon: "check" as const,
      tone: "green" as const,
    },
    {
      label: "Listing fees collected",
      value: formatRwf(completedListingFeeAmount),
      icon: "home" as const,
      tone: "blue" as const,
    },
    {
      label: "Pending payment amount",
      value: formatRwf(pendingPaymentGroup?._sum.amount),
      icon: "clock" as const,
      tone: "yellow" as const,
    },
    {
      label: "Platform fees accrued",
      value: formatRwf(platformFeeTotals._sum.platformFee),
      icon: "home" as const,
      tone: "blue" as const,
    },
    {
      label: "Agent commissions paid",
      value: formatRwf(paidCommissionTotals._sum.amount),
      icon: "agent" as const,
      tone: "violet" as const,
    },
    {
      label: "Completed transactions",
      value: completedTransactionTotals._count._all,
      icon: "check" as const,
      tone: "green" as const,
    },
    {
      label: "Refunded payments",
      value: formatRwf(refundedPaymentTotals._sum.amount),
      icon: "clock" as const,
      tone: "yellow" as const,
    },
  ];
  const sectionDescription: Record<PaymentSection, string> = {
    overview:
      "Payments received, platform fees, commissions, and transaction activity across ILS.",
    all: "Review and manage manual payment records and property transactions.",
    fees: `Configured listing fees are ${formatRwf(Number(saleListingFee))} for sale and ${formatRwf(Number(rentalListingFee))} for rental listings.`,
    platform: `Platform fees are recorded separately from payment amounts. Current configured rate: ${platformFeeRate}%.`,
    commission: `Agent commission rate: ${commissionRate}%. Basis: ${humanize(commissionBasis)}.`,
    transactions: "Completed sale and rental transactions with their platform fee breakdown.",
    pending: "Payments awaiting manual verification and confirmation.",
    failed: "Payments marked failed, including their recorded reasons and references.",
    refunds: "Payments refunded after verification, with recorded reasons and dates.",
    revenue: "Review payment, platform-fee, and agent-payout totals for a selected period.",
  };

  const paymentTableTitle =
    section === "overview"
      ? "Recent payments"
      : section === "fees"
        ? "Seller listing fee payments"
        : section === "pending"
          ? "Pending payments"
          : section === "failed"
            ? "Failed payments"
            : section === "refunds"
              ? "Refunded payments"
              : section === "revenue"
                ? "Payments in selected period"
                : "All payment records";
  const transactionTableTitle =
    section === "overview"
      ? "Recent property transactions"
      : section === "platform"
        ? "Completed transactions and platform fees"
        : section === "transactions"
          ? "Completed transactions"
          : section === "revenue"
            ? "Transactions in selected period"
            : "Property transactions";

  return (
    <AdminShell
      active="payments"
      currentSubsection={section}
      adminName={adminName}
      breadcrumb="ILS Admin / Payments & Revenue"
      title="Payments & Revenue"
    >
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">
          {sectionTitles[section]}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          {sectionDescription[section]}
        </p>
      </div>

      {section === "revenue" ? (
        <DateRangeFilter
          from={searchParams.from ?? defaultFrom.toISOString().slice(0, 10)}
          query={query}
          to={searchParams.to ?? defaultTo.toISOString().slice(0, 10)}
        />
      ) : null}
      {dateError ? (
        <p
          aria-live="polite"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          Choose a valid date range where the start date is not after the end date.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <AdminStatCard {...card} key={card.label} />
        ))}
      </div>

      {showAnalytics && !dateError ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <ChartCard
            description="Payment record counts by verification status"
            title="Payment status"
          >
            <AdminDonutChart
              centerLabel="payments"
              slices={paymentStatusSlices}
            />
          </ChartCard>
          <ChartCard
            description="Completed payments grouped by purpose"
            title="Completed payments by purpose"
          >
            <AdminDonutChart
              centerLabel="payments"
              slices={paymentPurposeSlices}
            />
          </ChartCard>
          <ChartCard
            description="Completed payment records by manual payment method"
            title="Payment methods"
          >
            <AdminBarChart items={paymentMethodBars} />
          </ChartCard>
          <ChartCard
            description="Sale and rental transaction status"
            title="Property transaction status"
          >
            <AdminDonutChart
              centerLabel="transactions"
              slices={transactionStatusSlices}
            />
          </ChartCard>
          <ChartCard
            description="Commission records by payout status"
            title="Agent commission status"
          >
            <AdminDonutChart
              centerLabel="commissions"
              slices={commissionStatusSlices}
            />
          </ChartCard>
          <ChartCard
            description="Amounts verified as received, by month · RWF"
            title="Monthly revenue received"
          >
            <AdminLineChart items={monthlyPaymentItems} />
          </ChartCard>
          <ChartCard
            description="Platform fees on completed transactions, by month · RWF"
            title="Monthly platform fees"
          >
            <AdminLineChart items={monthlyPlatformFeeItems} />
          </ChartCard>
          <ChartCard
            description="Agent commissions recorded as paid, by month · RWF"
            title="Monthly agent commission payouts"
          >
            <AdminLineChart items={monthlyCommissionItems} />
          </ChartCard>
        </div>
      ) : null}

      {["overview", "all", "fees"].includes(section) ? (
        <section className="mt-6">
          <ManualPaymentForm
            methods={enabledPaymentMethods}
            receivingInstructions={receivingInstructionsSetting?.value ?? ""}
            receivingAccounts={receivingAccounts}
            receivingAccountsWarning={receivingAccountsWarning}
          />
          {section !== "fees" ? <ManualTransactionForm /> : null}
        </section>
      ) : null}

      {showPayments ? (
        <section className="mt-6">
          {section !== "overview" || paymentRows.length ? (
            <PaymentSearch
              from={searchParams.from ?? defaultFrom.toISOString().slice(0, 10)}
              query={query}
              section={section}
              to={searchParams.to ?? defaultTo.toISOString().slice(0, 10)}
            />
          ) : null}
          <RecordTable title={paymentTableTitle} rows={paymentRows} />
        </section>
      ) : null}

      {showTransactions ? (
        <section className="mt-6">
          {section === "all" || section === "revenue" ? (
            <PaymentSearch
              from={searchParams.from ?? defaultFrom.toISOString().slice(0, 10)}
              query={query}
              section={section}
              to={searchParams.to ?? defaultTo.toISOString().slice(0, 10)}
            />
          ) : null}
          <RecordTable title={transactionTableTitle} rows={transactionRows} />
        </section>
      ) : null}

      {section === "commission" ? (
        <section className="mt-6">
          <PaymentSearch
            from={searchParams.from ?? defaultFrom.toISOString().slice(0, 10)}
            query={query}
            section={section}
            to={searchParams.to ?? defaultTo.toISOString().slice(0, 10)}
          />
          <RecordTable title="Agent commission records" rows={commissionRows} />
        </section>
      ) : null}
    </AdminShell>
  );
}
