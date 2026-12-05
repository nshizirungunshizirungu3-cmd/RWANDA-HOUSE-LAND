import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import AdminShell from "../admin-shell";
import AdminStatCard from "../admin-stat-card";
import ViewRecordLink from "../view-record-link";
import SystemSettingsForm from "../system-settings-form";
import ManualPaymentForm from "../manual-payment-form";
import PaymentStatusControl from "../payment-status-control";
import ManualTransactionForm from "../manual-transaction-form";
import TransactionStatusControl from "../transaction-status-control";
import {
  AdminBarChart,
  AdminDonutChart,
  AdminGroupedBarChart,
} from "../admin-charts";
import StaffAccessManager from "../staff-access-manager";
import PaymentsRevenueManagement from "../payments-revenue-management";
import MessagesSupportManagement from "../messages-support-management";
import ReportsAnalyticsManagement from "../reports-analytics-management";
import SystemMonitoringManagement from "../system-monitoring-management";
import {
  hasAdminPermission,
  isSuperAdmin,
  type AdminPermissionKey,
} from "@/lib/admin-permissions";
import { getAdminSession } from "@/lib/admin-auth";
import { getMfaEncryptionKey } from "@/lib/admin-mfa";
import {
  decryptPaymentReceivingAccounts,
  getPaymentAccountEncryptionKey,
  type PaymentReceivingAccount,
} from "@/lib/payment-settings";
import { getPrisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export const instant = false;

type Props = {
  params: Promise<{ module: string }>;
  searchParams: Promise<{
    category?: string;
    district?: string;
    from?: string;
    page?: string;
    province?: string;
    q?: string;
    section?: string;
    to?: string;
  }>;
};

type Row = {
  id: string;
  name: string;
  detail: string;
  status: string;
  updated: string;
  paymentStatus?: string;
  transactionStatus?: string;
  recordModule?: string;
  auditRole?: string;
  auditAction?: string;
  auditDetails?: string;
  ipAddress?: string | null;
  device?: string;
  location?: string;
};

const modules = {
  customers: { active: "customers", title: "Customer Management" },
  kyc: { active: "kyc", title: "KYC Management" },
  payments: { active: "payments", title: "Payments & Revenue" },
  messages: { active: "messages", title: "Messages & Support" },
  reports: { active: "reports", title: "Reports & Analytics" },
  staff: { active: "staff", title: "Admin & Staff Management" },
  settings: { active: "settings", title: "System Settings" },
  audit: { active: "audit", title: "Audit & Security" },
  monitoring: { active: "monitoring", title: "System Monitoring" },
} as const;

const dateFormatter = new Intl.DateTimeFormat("en-RW", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Kigali",
});
const auditTimestampFormatter = new Intl.DateTimeFormat("en-RW", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Kigali",
});

const modulePermissions: Record<string, AdminPermissionKey> = {
  customers: "customers.manage",
  kyc: "kyc.review",
  payments: "payments.manage",
  messages: "messages.manage",
  reports: "reports.view",
  staff: "staff.manage",
  settings: "settings.manage",
  audit: "audit.view",
  monitoring: "audit.view",
};

function Table({
  module,
  rows,
  section,
}: {
  module: string;
  rows: Row[];
  section?: string;
}) {
  if (!rows.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center text-sm text-slate-500">
        No records match this view.
      </div>
    );
  }

  if (module === "audit") {
    return <AuditTable rows={rows} />;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="admin-data-table w-full min-w-[760px] text-left">
        <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
          <tr>
            <th className="px-4 py-3">Record</th>
            <th className="px-4 py-3">Details</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr className="hover:bg-blue-50/40" key={row.id}>
              <td className="px-4 py-3">
                <span className="block max-w-[280px] truncate text-sm font-semibold text-slate-800">
                  {row.name}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {row.id}
                </span>
              </td>
              <td className="max-w-[320px] truncate px-4 py-3 text-sm text-slate-600">
                {row.detail}
              </td>
              <td className="px-4 py-3 text-sm text-slate-600">
                {row.status.replaceAll("_", " ")}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                {dateFormatter.format(new Date(row.updated))}
              </td>
              <td className="px-4 py-3">
                {module === "kyc" && section === "audit" ? null : (
                  <ViewRecordLink
                    href={`/admin/${row.recordModule ?? module}/${encodeURIComponent(row.id)}`}
                    label={module}
                  />
                )}
                {module === "payments" && row.paymentStatus ? (
                  <PaymentStatusControl
                    paymentId={row.id}
                    status={row.paymentStatus}
                  />
                ) : null}
                {module === "payments" && row.transactionStatus ? (
                  <TransactionStatusControl
                    status={row.transactionStatus}
                    transactionId={row.id}
                  />
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AuditTable({ rows }: { rows: Row[] }) {
  return (
    <>
      <div className="grid gap-3 lg:hidden">
        {rows.map((row) => (
          <article
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            key={row.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-800">
                  {row.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {row.auditRole ?? "Unknown role"}
                </p>
              </div>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800">
                {(row.auditAction ?? row.status).replaceAll("_", " ")}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div className="col-span-2">
                <dt className="font-medium text-slate-500">Timestamp</dt>
                <dd className="mt-0.5 text-slate-700">
                  {auditTimestampFormatter.format(new Date(row.updated))}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-slate-500">IP address</dt>
                <dd className="mt-0.5 break-all font-mono text-slate-700">
                  {row.ipAddress || "Not recorded"}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-slate-500">Location</dt>
                <dd className="mt-0.5 text-slate-700">
                  {row.location || "Unavailable"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="font-medium text-slate-500">Device / Browser</dt>
                <dd className="mt-0.5 break-words text-slate-700">
                  {row.device || "Not recorded"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="font-medium text-slate-500">Record / Page</dt>
                <dd className="mt-0.5 break-words text-slate-700">
                  {row.detail || "System activity"}
                </dd>
              </div>
            </dl>
            {row.auditDetails ? (
              <details className="mt-3 border-t border-slate-100 pt-3 text-xs">
                <summary className="cursor-pointer font-semibold text-[#1768ac]">
                  View event details
                </summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                  {row.auditDetails}
                </pre>
              </details>
            ) : null}
            <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
              <ViewRecordLink
                href={`/admin/audit/${encodeURIComponent(row.id)}`}
                label="audit event"
              />
            </div>
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block">
        <table className="admin-data-table w-full min-w-[1260px] text-left">
          <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">User / Role</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">IP address</th>
              <th className="px-4 py-3">Device / Browser</th>
              <th className="px-4 py-3">Location</th>
              <th className="px-4 py-3">Record / Page</th>
              <th className="px-4 py-3">View</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr className="hover:bg-blue-50/40" key={row.id}>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-600">
                  {auditTimestampFormatter.format(new Date(row.updated))}
                </td>
                <td className="px-4 py-3">
                  <span className="block max-w-[190px] truncate text-sm font-semibold text-slate-800">
                    {row.name}
                  </span>
                  <span className="text-xs text-slate-500">
                    {row.auditRole ?? "Unknown role"}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm font-semibold text-slate-700">
                  {(row.auditAction ?? row.status).replaceAll("_", " ")}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                  {row.ipAddress || "Not recorded"}
                </td>
                <td className="max-w-[200px] px-4 py-3 text-xs text-slate-600">
                  {row.device || "Not recorded"}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {row.location || "Unavailable"}
                </td>
                <td className="max-w-[260px] px-4 py-3 text-xs text-slate-600">
                  <span className="block">{row.detail || "System activity"}</span>
                  {row.auditDetails ? (
                    <details className="mt-2 max-w-xs">
                      <summary className="cursor-pointer font-semibold text-[#1768ac]">
                        View event details
                      </summary>
                      <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                        {row.auditDetails}
                      </pre>
                    </details>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <ViewRecordLink
                    href={`/admin/audit/${encodeURIComponent(row.id)}`}
                    label="audit event"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function SearchForm({ query, section }: { query: string; section: string }) {
  return (
    <form action="" className="mb-5 flex flex-wrap gap-2" method="get">
      {section ? <input name="section" type="hidden" value={section} /> : null}
      <label className="sr-only" htmlFor="module-search">
        Search records
      </label>
      <input
        className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm"
        defaultValue={query}
        id="module-search"
        maxLength={100}
        name="q"
        placeholder="Search records"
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

function ReportDateFilter({
  from,
  to,
  section,
}: {
  from: string;
  to: string;
  section: string;
}) {
  return (
    <form action="" className="mb-5 flex flex-wrap items-end gap-3" method="get">
      <input name="section" type="hidden" value={section} />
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

function ReportTable({ rows }: { rows: Row[] }) {
  if (!rows.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
        No records for this report and date range.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="admin-data-table w-full min-w-[640px] text-left">
        <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
          <tr>
            <th className="px-4 py-3">Record</th>
            <th className="px-4 py-3">Details</th>
            <th className="px-4 py-3">Status / Count</th>
            <th className="px-4 py-3">Date</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-4 py-3 text-sm font-semibold text-slate-800">{row.name}</td>
              <td className="px-4 py-3 text-sm text-slate-600">{row.detail}</td>
              <td className="px-4 py-3 text-sm text-slate-600">{row.status}</td>
              <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">
                {row.updated === "" ? "—" : dateFormatter.format(new Date(row.updated))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function parseDateInput(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? null
    : parsed;
}

const auditSectionFilters: Record<
  string,
  Prisma.AdminAuditEventWhereInput
> = {
  overview: {},
  user: {
    adminId: null,
    OR: [
      { action: { startsWith: "SELLER_" } },
      { action: { startsWith: "AGENT_" } },
      { action: { startsWith: "CUSTOMER_" } },
      { action: { startsWith: "USER_" } },
      { action: { startsWith: "PUBLIC_" } },
    ],
  },
  admin: { adminId: { not: null } },
  seller: {
    OR: [
      { resourceType: { equals: "seller", mode: "insensitive" } },
      { action: { startsWith: "SELLER_" } },
    ],
  },
  agent: {
    OR: [
      { resourceType: { equals: "agent", mode: "insensitive" } },
      { action: { startsWith: "AGENT_" } },
    ],
  },
  customer: {
    OR: [
      { resourceType: { equals: "customer", mode: "insensitive" } },
      { action: { startsWith: "CUSTOMER_" } },
    ],
  },
  logins: {
    AND: [
      { action: { contains: "LOGIN" } },
      {
        NOT: [
          { action: { contains: "FAILED" } },
          { action: { contains: "BLOCKED" } },
        ],
      },
    ],
  },
  "failed-logins": {
    OR: [
      { action: { contains: "LOGIN_FAILED" } },
      { action: { contains: "LOGIN_BLOCKED" } },
      { action: { contains: "MFA_LOGIN_FAILED" } },
    ],
  },
  "ip-addresses": { ipAddress: { not: null } },
  security: {
    OR: [
      { action: { contains: "FAILED" } },
      { action: { contains: "BLOCKED" } },
      { action: { contains: "MFA" } },
      { action: { contains: "REVOKED" } },
      { action: { contains: "SECURITY" } },
    ],
  },
  permissions: {
    OR: [
      { action: { contains: "PERMISSION" } },
      { action: { contains: "ROLE" } },
    ],
  },
};

function getAuditActorRole(event: {
  adminId: string | null;
  action: string;
  details: Prisma.JsonValue | null;
  admin: {
    email: string;
    roles: { role: { name: string } }[];
  } | null;
}) {
  const details = event.details;
  if (
    details &&
    typeof details === "object" &&
    !Array.isArray(details) &&
    "actorRole" in details &&
    typeof details.actorRole === "string"
  ) {
    return details.actorRole;
  }
  if (event.adminId) {
    const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const hasSuperAdminRole =
      event.admin?.roles.some(({ role }) => role.name === "SUPER_ADMIN") ??
      false;
    const matchesSuperAdminEmail = Boolean(
      superAdminEmail &&
        event.admin?.email.toLowerCase() === superAdminEmail,
    );
    return hasSuperAdminRole || matchesSuperAdminEmail
      ? "Super Admin"
      : "Admin";
  }
  if (event.action.startsWith("SELLER_")) return "Seller";
  if (event.action.startsWith("AGENT_")) return "Agent";
  if (event.action.startsWith("CUSTOMER_")) return "Customer";
  if (event.action.startsWith("ADMIN_")) return "Admin";
  if (event.action.startsWith("SYSTEM_")) return "System";
  if (event.action.startsWith("PUBLIC_")) return "Guest";
  return "Unknown";
}

function redactAuditDetails(
  value: Prisma.JsonValue | undefined,
): Prisma.JsonValue {
  if (value === undefined) return null;
  if (Array.isArray(value)) {
    return value.map((item) => redactAuditDetails(item));
  }
  if (value && typeof value === "object") {
    const redacted: Prisma.JsonObject = {};
    for (const [key, item] of Object.entries(value)) {
      redacted[key] = /password|secret|token|credential|authorization|cookie|email|phone|identifier|document|ip.?address|user.?agent/i.test(
        key,
      )
        ? "[redacted]"
        : redactAuditDetails(item);
    }
    return redacted;
  }
  return typeof value === "string" && value.length > 500
    ? `${value.slice(0, 500)}…`
    : value;
}

function getAuditDeviceLabel(userAgent: string | null) {
  if (!userAgent) return "Not recorded";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Firefox\//.test(userAgent)
      ? "Firefox"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Other browser";
  const device = /Android/.test(userAgent)
    ? "Android"
    : /iPhone|iPad|iPod/.test(userAgent)
      ? "iOS"
      : /Windows/.test(userAgent)
        ? "Windows"
        : /Mac OS/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "Unknown device";
  return `${browser} · ${device}`;
}

function auditPageHref(section: string, query: string, page: number) {
  const params = new URLSearchParams({ section, page: String(page) });
  if (query) params.set("q", query);
  return `/admin/audit?${params.toString()}`;
}

async function AdminModulePage({ params, searchParams }: Props) {
  const admin = await getAdminSession();
  if (!admin) redirect("/admin/login");

  const [{ module }, query] = await Promise.all([params, searchParams]);
  const config = modules[module as keyof typeof modules];
  if (!config) notFound();
  if (!(await hasAdminPermission(admin.id, modulePermissions[module]))) notFound();

  if (module === "payments") {
    return (
      <PaymentsRevenueManagement
        adminName={admin.name}
        searchParams={query}
      />
    );
  }
  if (module === "messages") {
    return (
      <MessagesSupportManagement
        adminName={admin.name}
        searchParams={query}
      />
    );
  }
  if (module === "reports") {
    return (
      <ReportsAnalyticsManagement
        adminName={admin.name}
        searchParams={query}
      />
    );
  }
  if (module === "monitoring") {
    return (
      <SystemMonitoringManagement
        adminName={admin.name}
        section={query.section ?? "overview"}
        searchQuery={query.q ?? ""}
      />
    );
  }

  const section =
    query.section ??
    (module === "staff"
      ? "overview"
      : module === "settings"
        ? "general"
        : module === "audit"
          ? "overview"
          : "");
  const search = query.q?.trim().slice(0, 100) ?? "";
  const prisma = getPrisma();
  const today = new Date();
  const defaultFrom = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 29));
  const fromDate = query.from ? parseDateInput(query.from) : defaultFrom;
  const toDate = query.to ? parseDateInput(query.to) : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const reportDateError =
    (query.from !== undefined && !fromDate) ||
    (query.to !== undefined && !toDate) ||
    (fromDate && toDate && fromDate > toDate);
  const reportFromValue = fromDate?.toISOString().slice(0, 10) ?? query.from ?? "";
  const reportToValue = toDate?.toISOString().slice(0, 10) ?? query.to ?? "";
  const dateRange = fromDate && toDate
    ? {
        gte: fromDate,
        lt: new Date(toDate.getTime() + 24 * 60 * 60 * 1000),
      }
    : undefined;
  let rows: Row[] = [];
  let cards: {
    label: string;
    value: number | string;
    tone: "blue" | "green" | "yellow";
  }[] = [];
  let description = "";
  let reportSlices: { label: string; count: number; color: string }[] = [];
  let reportBars: { label: string; value: number; color: string }[] = [];
  let auditMonthlyBars: { label: string; value: number; color: string }[] = [];
  let auditOutcomeSlices: { label: string; count: number; color: string }[] = [];
  let kycStatusSlices: { label: string; count: number; color: string }[] = [];
  let kycAccountStatusSlices: {
    label: string;
    count: number;
    color: string;
  }[] = [];
  let kycAccountTypeBars: { label: string; value: number; color: string }[] = [];
  let kycMonthlyItems: { label: string; values: number[] }[] = [];
  let kycMonthlySeries: { label: string; color: string }[] = [];
  let settingsFormValues: Record<string, string> | null = null;
  let auditPagination: {
    page: number;
    total: number;
    hasNext: boolean;
  } | null = null;
  let mfaEncryptionReady = false;
  const mfaAdminCounts = { total: 0, enrolled: 0 };
  const paymentAccountState: {
    accounts: PaymentReceivingAccount[];
    encryptionReady: boolean;
    warning: string;
  } = { accounts: [], encryptionReady: false, warning: "" };
  let staffAccessData: {
    currentAdminId: string;
    isSuperAdmin: boolean;
    admins: {
      id: string;
      name: string;
      email: string;
      createdAt: string;
      isSuperAdmin: boolean;
      roleIds: string[];
      roleNames: string[];
    }[];
    roles: {
      id: string;
      name: string;
      description: string | null;
      isSystem: boolean;
      permissionKeys: string[];
    }[];
    permissions: { key: string; description: string }[];
    sessions: {
      id: string;
      adminId: string;
      adminName: string;
      adminEmail: string;
      createdAt: string;
      expiresAt: string;
    }[];
    recentEvents: {
      id: string;
      action: string;
      actorName: string | null;
      resourceType: string;
      createdAt: string;
    }[];
    overviewCharts: {
      accountTypes: { label: string; count: number; color: string }[];
      sessionStatuses: { label: string; count: number; color: string }[];
      roleAssignments: { label: string; value: number; color: string }[];
      permissionCounts: { label: string; value: number; color: string }[];
      activityTypes: { label: string; count: number; color: string }[];
      monthlyItems: { label: string; values: number[] }[];
      monthlySeries: { label: string; color: string }[];
    };
  } | null = null;
  let transactionRows: Row[] = [];

  if (module === "customers") {
    const where = {
      role: "CUSTOMER" as const,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
              { phone: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [total, activeCount, customers] = await Promise.all([
      prisma.marketplaceUser.count({ where: { role: "CUSTOMER" } }),
      prisma.marketplaceUser.count({ where: { role: "CUSTOMER", isActive: true } }),
      prisma.marketplaceUser.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          province: true,
          district: true,
        },
      }),
    ]);
    cards = [
      { label: "Total customers", value: total, tone: "blue" },
      { label: "Active customers", value: activeCount, tone: "green" },
      { label: "Inactive customers", value: total - activeCount, tone: "yellow" },
    ];
    rows = customers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      detail:
        [customer.phone, customer.email, [customer.district, customer.province].filter(Boolean).join(", ")]
          .filter(Boolean)
          .join(" · ") || "No contact details",
      status: customer.isActive ? "ACTIVE" : "INACTIVE",
      updated: customer.createdAt.toISOString(),
    }));
    description = "Customer accounts and registration records.";
  } else if (module === "kyc") {
    const inactiveFilter: Prisma.KycRecordWhereInput = {
      OR: [
        { marketplaceUser: { is: { isActive: false } } },
        { agent: { is: { isActive: false } } },
      ],
    };
    const conditions: Prisma.KycRecordWhereInput[] = [];
    if (section === "pending") conditions.push({ status: "PENDING" });
    if (section === "verified") conditions.push({ status: "VERIFIED" });
    if (section === "rejected") conditions.push({ status: "REJECTED" });
    if (section === "control") {
      conditions.push({
        OR: [
          { status: "BLOCKED" },
          { marketplaceUser: { is: { isActive: false } } },
          { agent: { is: { isActive: false } } },
        ],
      });
    }
    if (search) {
      conditions.push({
        OR: [
          { legalName: { contains: search, mode: "insensitive" } },
          { documentType: { contains: search, mode: "insensitive" } },
          {
            marketplaceUser: {
              is: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { email: { contains: search, mode: "insensitive" } },
                  { phone: { contains: search, mode: "insensitive" } },
                ],
              },
            },
          },
          {
            agent: {
              is: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { email: { contains: search, mode: "insensitive" } },
                  { phone: { contains: search, mode: "insensitive" } },
                ],
              },
            },
          },
        ],
      });
    }
    const where: Prisma.KycRecordWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};
    const [total, pending, verified, rejected, blocked, inactive] = await Promise.all([
      prisma.kycRecord.count(),
      prisma.kycRecord.count({ where: { status: "PENDING" } }),
      prisma.kycRecord.count({ where: { status: "VERIFIED" } }),
      prisma.kycRecord.count({ where: { status: "REJECTED" } }),
      prisma.kycRecord.count({ where: { status: "BLOCKED" } }),
      prisma.kycRecord.count({ where: inactiveFilter }),
    ]);
    cards = [
      { label: "Total KYC records", value: total, tone: "blue" },
      { label: "Verified", value: verified, tone: "green" },
      { label: "Pending", value: pending, tone: "yellow" },
      { label: "Rejected", value: rejected, tone: "yellow" },
      { label: "Blocked", value: blocked, tone: "yellow" },
      { label: "Inactive accounts", value: inactive, tone: "yellow" },
    ];
    if (section === "overview") {
      const chartStartDate = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1),
      );
      const chartEndDate = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
      );
      const [
        active,
        unlinked,
        sellers,
        agents,
        customers,
        monthlyRecords,
      ] = await Promise.all([
        prisma.kycRecord.count({
          where: {
            OR: [
              { marketplaceUser: { is: { isActive: true } } },
              { agent: { is: { isActive: true } } },
            ],
          },
        }),
        prisma.kycRecord.count({
          where: { marketplaceUserId: null, agentId: null },
        }),
        prisma.kycRecord.count({
          where: {
            agentId: null,
            marketplaceUser: { is: { role: "SELLER" } },
          },
        }),
        prisma.kycRecord.count({ where: { agentId: { not: null } } }),
        prisma.kycRecord.count({
          where: {
            agentId: null,
            marketplaceUser: { is: { role: "CUSTOMER" } },
          },
        }),
        prisma.kycRecord.findMany({
          where: {
            submittedAt: { gte: chartStartDate, lt: chartEndDate },
          },
          select: {
            submittedAt: true,
            marketplaceUser: { select: { role: true } },
            agentId: true,
          },
        }),
      ]);
      kycStatusSlices = [
        { label: "Verified", count: verified, color: "#10b981" },
        { label: "Pending", count: pending, color: "#f59e0b" },
        { label: "Rejected", count: rejected, color: "#ef4444" },
        { label: "Blocked", count: blocked, color: "#64748b" },
      ];
      kycAccountStatusSlices = [
        { label: "Active", count: active, color: "#10b981" },
        { label: "Inactive", count: inactive, color: "#f59e0b" },
        { label: "Unlinked", count: unlinked, color: "#94a3b8" },
      ];
      kycAccountTypeBars = [
        { label: "Sellers", value: sellers, color: "#1768ac" },
        { label: "Agents", value: agents, color: "#8b5cf6" },
        { label: "Customers", value: customers, color: "#10b981" },
        { label: "Unlinked", value: unlinked, color: "#94a3b8" },
      ];
      kycMonthlySeries = [
        { label: "Sellers", color: "#1768ac" },
        { label: "Agents", color: "#8b5cf6" },
        { label: "Customers", color: "#10b981" },
        { label: "Unlinked", color: "#94a3b8" },
      ];
      const months = Array.from({ length: 6 }, (_, index) => {
        const month = new Date(
          Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + index, 1),
        );
        return {
          key: month.toISOString().slice(0, 7),
          label: new Intl.DateTimeFormat("en-RW", {
            month: "short",
            timeZone: "UTC",
          }).format(month),
        };
      });
      const monthlyCounts = new Map<string, number[]>();
      for (const month of months) monthlyCounts.set(month.key, [0, 0, 0, 0]);
      const typeIndexes: Record<string, number> = {
        SELLER: 0,
        AGENT: 1,
        CUSTOMER: 2,
        UNLINKED: 3,
      };
      for (const record of monthlyRecords) {
        const monthKey = record.submittedAt.toISOString().slice(0, 7);
        const type = record.agentId
          ? "AGENT"
          : record.marketplaceUser?.role ?? "UNLINKED";
        const counts = monthlyCounts.get(monthKey);
        const typeIndex = typeIndexes[type] ?? typeIndexes.UNLINKED;
        if (counts) counts[typeIndex] = (counts[typeIndex] ?? 0) + 1;
      }
      kycMonthlyItems = months.map((month) => ({
        label: month.label,
        values: monthlyCounts.get(month.key) ?? [0, 0, 0, 0],
      }));
    }
    if (section === "audit") {
      const auditWhere: Prisma.AdminAuditEventWhereInput = {
        action: { startsWith: "KYC_" },
        ...(search
          ? {
              OR: [
                { action: { contains: search, mode: "insensitive" } },
                { actorName: { contains: search, mode: "insensitive" } },
                { resourceId: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      };
      const events = await prisma.adminAuditEvent.findMany({
        where: auditWhere,
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          actorName: true,
          action: true,
          resourceType: true,
          resourceId: true,
          details: true,
          createdAt: true,
        },
      });
      rows = events.map((event) => ({
        id: event.id,
        name: event.action.replace(/^KYC_/, "").replaceAll("_", " "),
        detail: [
          event.actorName ?? "System",
          event.resourceType,
          event.resourceId ? `Record ${event.resourceId}` : null,
          event.details ? JSON.stringify(event.details) : null,
        ]
          .filter(Boolean)
          .join(" · "),
        status: "Audit event",
        updated: event.createdAt.toISOString(),
      }));
      description =
        "KYC submission, review, document access, control, and deletion history. Document contents are never shown in the audit list.";
    } else {
      const records = await prisma.kycRecord.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        take: 50,
        select: {
          id: true,
          status: true,
          legalName: true,
          documentType: true,
          submittedAt: true,
          marketplaceUser: {
            select: {
              name: true,
              email: true,
              phone: true,
              role: true,
              isActive: true,
            },
          },
          agent: {
            select: { name: true, email: true, phone: true, isActive: true },
          },
          _count: { select: { documents: true } },
        },
      });
      rows = records.map((record) => {
        const ownerIsActive =
          record.agent?.isActive ?? record.marketplaceUser?.isActive;
        const ownerRole = record.agent
          ? "Agent"
          : record.marketplaceUser?.role ?? "Unlinked account";
        const ownerContact = [
          record.marketplaceUser?.email ?? record.agent?.email,
          record.marketplaceUser?.phone ?? record.agent?.phone,
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          id: record.id,
          name:
            record.legalName ??
            record.marketplaceUser?.name ??
            record.agent?.name ??
            "Unassigned identity",
          detail: [
            ownerRole,
            record.documentType,
            ownerContact,
            `${record._count.documents} private file(s)`,
          ]
            .filter(Boolean)
            .join(" · "),
          status: `${record.status}${ownerIsActive === false ? " · INACTIVE ACCOUNT" : ""}`,
          updated: record.submittedAt.toISOString(),
        };
      });
      description =
        section === "control"
          ? "Review blocked KYC records and records linked to inactive accounts. Open a record to block, reopen, or delete it with a documented legal basis."
          : "KYC records for sellers, agents, and customers. Identity documents and numbers are limited to authorized reviewers.";
    }
  } else if (module === "payments") {
    const status =
      section === "pending"
        ? "PENDING"
        : section === "failed"
          ? "FAILED"
          : section === "refunds"
            ? "REFUNDED"
            : undefined;
    const transactionWhere =
      section === "transactions" ? { status: "COMPLETED" as const } : undefined;
    const [total, pending, completed, payments, transactions] = await Promise.all([
      prisma.payment.count(),
      prisma.payment.count({ where: { status: "PENDING" } }),
      prisma.payment.aggregate({
        where: { status: "COMPLETED" },
        _sum: { amount: true },
      }),
      prisma.payment.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: "desc" },
        take: 50,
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
        },
      }),
      prisma.propertyTransaction.findMany({
        where: transactionWhere,
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          amount: true,
          transactionType: true,
          status: true,
          createdAt: true,
          listing: { select: { title: true } },
        },
      }),
    ]);
    cards = [
      { label: "Payment records", value: total, tone: "blue" },
      { label: "Pending payments", value: pending, tone: "yellow" },
      { label: "Recorded revenue", value: `RWF ${Number(completed._sum.amount ?? 0).toLocaleString("en-RW")}`, tone: "green" },
    ];
    rows = payments.map((payment) => ({
      id: payment.id,
      name: `${payment.currency} ${Number(payment.amount).toLocaleString("en-RW")}`,
      detail: [payment.purpose, payment.method, payment.payer?.name, payment.reference]
        .filter(Boolean)
        .join(" · "),
      status: payment.status,
      updated: payment.createdAt.toISOString(),
      paymentStatus: payment.status,
    }));
    transactionRows = transactions.map((transaction) => ({
      id: transaction.id,
      name: transaction.listing.title,
      detail: `${transaction.transactionType} · RWF ${Number(transaction.amount).toLocaleString("en-RW")}`,
      status: transaction.status,
      updated: transaction.createdAt.toISOString(),
      transactionStatus: transaction.status,
      recordModule: "transactions",
    }));
    description = "Manual payment records only; no payment gateway is connected.";
  } else if (module === "staff") {
    const adminWhere: Prisma.AdminUserWhereInput =
      search && (section === "admins" || section === "staff-accounts")
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};
    const currentAdminIsSuperAdmin = await isSuperAdmin(admin.id);
    const chartStartDate = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1),
    );
    const chartEndDate = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1),
    );
    const [
      adminCount,
      admins,
      roles,
      permissions,
      sessions,
      activeSessionCount,
      expiredSessionCount,
      recentEvents,
      activityEvents,
    ] = await Promise.all([
      prisma.adminUser.count(),
      prisma.adminUser.findMany({
        where: adminWhere,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          roles: {
            select: {
              role: {
                select: {
                  id: true,
                  name: true,
                  isSystem: true,
                  permissions: { select: { permission: { select: { key: true } } } },
                },
              },
            },
          },
        },
      }),
      prisma.adminRole.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          isSystem: true,
          permissions: { select: { permission: { select: { key: true } } } },
        },
      }),
      prisma.adminPermission.findMany({
        orderBy: { key: "asc" },
        select: { key: true, description: true },
      }),
      prisma.adminSession.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          adminId: true,
          createdAt: true,
          expiresAt: true,
          admin: { select: { name: true, email: true } },
        },
      }),
      prisma.adminSession.count({
        where: { expiresAt: { gt: today } },
      }),
      prisma.adminSession.count({
        where: { expiresAt: { lte: today } },
      }),
      prisma.adminAuditEvent.findMany({
        where: {
          resourceType: { in: ["AdminUser", "AdminRole", "AdminSession"] },
        },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          action: true,
          actorName: true,
          resourceType: true,
          createdAt: true,
        },
      }),
      prisma.adminAuditEvent.findMany({
        where: {
          resourceType: { in: ["AdminUser", "AdminRole", "AdminSession"] },
          createdAt: { gte: chartStartDate, lt: chartEndDate },
        },
        orderBy: { createdAt: "asc" },
        select: { action: true, createdAt: true },
      }),
    ]);
    const roleColors = [
      "#1768ac",
      "#16a34a",
      "#f2cb19",
      "#8b5cf6",
      "#14b8a6",
      "#f97316",
      "#ef4444",
    ];
    const adminAccounts = admins.map((account) => ({
      id: account.id,
      name: account.name,
      email: account.email,
      createdAt: account.createdAt.toISOString(),
      isSuperAdmin:
        account.roles.some(({ role }) => role.name === "SUPER_ADMIN") ||
        account.email.toLowerCase() ===
          process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase(),
      roleIds: account.roles.map(({ role }) => role.id),
      roleNames: account.roles.map(({ role }) => role.name),
    }));
    const superAdminCount = adminAccounts.filter(
      (account) => account.isSuperAdmin,
    ).length;
    const roleAssignments = roles.map((role, index) => ({
      label: role.name,
      value: adminAccounts.filter((account) =>
        account.roleIds.includes(role.id),
      ).length,
      color: roleColors[index % roleColors.length],
    }));
    const permissionCounts = roles.map((role, index) => ({
      label: role.name,
      value: role.permissions.filter(
        ({ permission }) =>
          role.isSystem || permission.key !== "settings.manage",
      ).length,
      color: roleColors[index % roleColors.length],
    }));
    const accessChangeActions = new Set([
      "ADMIN_ROLE_CREATED",
      "ADMIN_ROLE_PERMISSIONS_UPDATED",
      "ADMIN_ROLES_ASSIGNED",
    ]);
    const sessionRevocationActions = new Set(["ADMIN_SESSION_REVOKED"]);
    const accountCreationActions = new Set(["ADMIN_ACCOUNT_CREATED"]);
    const monthlyStarts = Array.from({ length: 6 }, (_, index) =>
      new Date(
        Date.UTC(
          chartStartDate.getUTCFullYear(),
          chartStartDate.getUTCMonth() + index,
          1,
        ),
      ),
    );
    cards = [
      { label: "Admin accounts", value: adminCount, tone: "blue" },
      { label: "Roles", value: roles.length, tone: "green" },
      { label: "Permissions", value: permissions.length, tone: "yellow" },
      { label: "Active login sessions", value: activeSessionCount, tone: "blue" },
    ];
    staffAccessData = {
      currentAdminId: admin.id,
      isSuperAdmin: currentAdminIsSuperAdmin,
      admins: adminAccounts,
      roles: roles.map((role) => ({
        id: role.id,
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
        permissionKeys: role.permissions
          .map(({ permission }) => permission.key)
          .filter(
            (key) => role.isSystem || key !== "settings.manage",
          ),
      })),
      permissions,
      sessions: sessions.map((session) => ({
        id: session.id,
        adminId: session.adminId,
        adminName: session.admin.name,
        adminEmail: session.admin.email,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      })),
      recentEvents: recentEvents.map((event) => ({
        id: event.id,
        action: event.action,
        actorName: event.actorName,
        resourceType: event.resourceType,
        createdAt: event.createdAt.toISOString(),
      })),
      overviewCharts: {
        accountTypes: [
          {
            label: "Super Admin",
            count: superAdminCount,
            color: "#1768ac",
          },
          {
            label: "Staff Admins",
            count: Math.max(0, adminCount - superAdminCount),
            color: "#80c813",
          },
        ],
        sessionStatuses: [
          { label: "Active", count: activeSessionCount, color: "#80c813" },
          { label: "Expired", count: expiredSessionCount, color: "#94a3b8" },
        ],
        roleAssignments,
        permissionCounts,
        activityTypes: [
          {
            label: "Admin accounts",
            count: activityEvents.filter((event) =>
              accountCreationActions.has(event.action),
            ).length,
            color: "#1768ac",
          },
          {
            label: "Roles & access",
            count: activityEvents.filter((event) =>
              accessChangeActions.has(event.action),
            ).length,
            color: "#8b5cf6",
          },
          {
            label: "Session revocations",
            count: activityEvents.filter((event) =>
              sessionRevocationActions.has(event.action),
            ).length,
            color: "#f97316",
          },
        ],
        monthlyItems: monthlyStarts.map((monthStart) => {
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
              timeZone: "UTC",
            }).format(monthStart),
            values: [
              admins.filter(
                (account) =>
                  account.createdAt >= monthStart &&
                  account.createdAt < monthEnd,
              ).length,
              activityEvents.filter(
                (event) =>
                  accessChangeActions.has(event.action) &&
                  event.createdAt >= monthStart &&
                  event.createdAt < monthEnd,
              ).length,
              activityEvents.filter(
                (event) =>
                  sessionRevocationActions.has(event.action) &&
                  event.createdAt >= monthStart &&
                  event.createdAt < monthEnd,
              ).length,
            ],
          };
        }),
        monthlySeries: [
          { label: "Admin accounts created", color: "#075d91" },
          { label: "Role & access changes", color: "#13b89a" },
          { label: "Sessions revoked", color: "#f97316" },
        ],
      },
    };
    description =
      "Manage administrator accounts, staff roles, permissions, access control, and login sessions.";
  } else if (module === "settings") {
    const settings = await prisma.systemSetting.findMany({
      orderBy: { key: "asc" },
      select: { key: true, value: true, updatedAt: true },
    });
    const settingValues = new Map(settings.map(({ key, value }) => [key, value]));
    settingsFormValues = {
      platformFeeRate: settingValues.get("platform_fee_rate") ?? "2.5",
      listingSaleFee: settingValues.get("listing_sale_fee_rwf") ?? "500",
      listingRentalFee: settingValues.get("listing_rental_fee_rwf") ?? "300",
      agentCommissionRate: settingValues.get("agent_commission_rate") ?? "0.2",
      agentCommissionBasis:
        settingValues.get("agent_commission_basis") ??
        "sale_or_full_rent_contract",
      payment_receiving_accounts: "",
      ils_name: settingValues.get("ils_name") ?? "ILS Rwanda House Land",
      ils_description: settingValues.get("ils_description") ?? "",
      default_country: settingValues.get("default_country") ?? "Rwanda",
      brand_logo_url: settingValues.get("brand_logo_url") ?? "",
      brand_favicon_url: settingValues.get("brand_favicon_url") ?? "",
      brand_primary_color: settingValues.get("brand_primary_color") ?? "#073b70",
      brand_accent_color: settingValues.get("brand_accent_color") ?? "#80a900",
      contact_phone: settingValues.get("contact_phone") ?? "",
      contact_email: settingValues.get("contact_email") ?? "",
      contact_address: settingValues.get("contact_address") ?? "",
      support_contact_options: settingValues.get("support_contact_options") ?? "",
      enabled_payment_methods:
        settingValues.get("enabled_payment_methods") ??
        "MANUAL_CASH,BANK_TRANSFER,MOBILE_MONEY,OTHER",
      payment_receiving_instructions:
        settingValues.get("payment_receiving_instructions") ?? "",
      admin_password_min_length:
        settingValues.get("admin_password_min_length") ?? "12",
      admin_password_require_uppercase:
        settingValues.get("admin_password_require_uppercase") ?? "false",
      admin_password_require_number:
        settingValues.get("admin_password_require_number") ?? "false",
      admin_mfa_enabled: settingValues.get("admin_mfa_enabled") ?? "false",
      data_retention_days: settingValues.get("data_retention_days") ?? "365",
      data_retention_policy:
        settingValues.get("data_retention_policy") ?? "manual_review",
      date_format: settingValues.get("date_format") ?? "DD/MM/YYYY",
      timezone: settingValues.get("timezone") ?? "Africa/Kigali",
      supported_countries: settingValues.get("supported_countries") ?? "Rwanda",
      supported_provinces: settingValues.get("supported_provinces") ?? "",
      supported_districts: settingValues.get("supported_districts") ?? "",
      supported_sectors: settingValues.get("supported_sectors") ?? "",
      supported_cells: settingValues.get("supported_cells") ?? "",
      supported_villages: settingValues.get("supported_villages") ?? "",
      location_hierarchy:
        settingValues.get("location_hierarchy") ?? "country-province-district",
      system_notifications_enabled:
        settingValues.get("system_notifications_enabled") ?? "false",
      email_notifications_enabled:
        settingValues.get("email_notifications_enabled") ?? "true",
      notification_recipient: settingValues.get("notification_recipient") ?? "",
    };
    paymentAccountState.encryptionReady = Boolean(
      getPaymentAccountEncryptionKey(),
    );
    const encryptedAccounts = settingValues.get(
      "payment_receiving_accounts_encrypted",
    );
    if (encryptedAccounts) {
      if (!paymentAccountState.encryptionReady) {
        paymentAccountState.warning =
          "Receiving accounts are encrypted. Restore PAYMENT_ACCOUNT_ENCRYPTION_KEY to view or change them.";
      } else {
        try {
          paymentAccountState.accounts =
            decryptPaymentReceivingAccounts(encryptedAccounts);
        } catch {
          paymentAccountState.encryptionReady = false;
          paymentAccountState.warning =
            "Receiving accounts could not be decrypted. Restore the original PAYMENT_ACCOUNT_ENCRYPTION_KEY.";
        }
      }
    } else if (!paymentAccountState.encryptionReady) {
      paymentAccountState.warning =
        "Set PAYMENT_ACCOUNT_ENCRYPTION_KEY before adding receiving accounts.";
    }
    mfaEncryptionReady = Boolean(getMfaEncryptionKey());
    const [totalAdmins, enrolledAdmins] = await Promise.all([
      prisma.adminUser.count(),
      prisma.adminUser.count({ where: { mfaSecretEncrypted: { not: null } } }),
    ]);
    mfaAdminCounts.total = totalAdmins;
    mfaAdminCounts.enrolled = enrolledAdmins;
    cards = [
      { label: "Saved settings", value: settings.length, tone: "blue" },
      { label: "Payment mode", value: "Manual", tone: "green" },
      {
        label: "Admin MFA",
        value: settingValues.get("admin_mfa_enabled") === "true" ? "Active" : "Off",
        tone: settingValues.get("admin_mfa_enabled") === "true" ? "green" : "yellow",
      },
    ];
    rows = settings.map((setting) => ({
      id: setting.key,
      name: setting.key.replaceAll("_", " "),
      detail: setting.value,
      status: "CONFIGURED",
      updated: setting.updatedAt.toISOString(),
    }));
    description =
      section === "roles" || section === "permissions"
        ? "Role and permission settings are managed through the shared Admin & Staff access controls."
        : "Configure ILS operations and security. Sensitive credentials are never stored in these settings.";
  } else if (module === "audit") {
    const parsedPage = Number(query.page);
    const page =
      Number.isSafeInteger(parsedPage) && parsedPage > 0
        ? Math.min(parsedPage, 1000)
        : 1;
    const searchFilter: Prisma.AdminAuditEventWhereInput = search
      ? {
          OR: [
            { action: { contains: search, mode: "insensitive" } },
            { actorName: { contains: search, mode: "insensitive" } },
            { resourceType: { contains: search, mode: "insensitive" } },
            { resourceId: { contains: search, mode: "insensitive" } },
            { ipAddress: { contains: search, mode: "insensitive" } },
            { userAgent: { contains: search, mode: "insensitive" } },
          ],
        }
      : {};
    const auditWhere: Prisma.AdminAuditEventWhereInput = {
      AND: [auditSectionFilters[section] ?? {}, searchFilter],
    };
    const [
      eventsWithExtra,
      matchingCount,
      allEventsCount,
      adminEventsCount,
      userEventsCount,
      failedLoginsCount,
      successfulLoginsCount,
      mfaChallengesCount,
      securityEventsCount,
    ] = await Promise.all([
      prisma.adminAuditEvent.findMany({
        where: auditWhere,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * 100,
        take: 101,
        select: {
          id: true,
          adminId: true,
          action: true,
          resourceType: true,
          resourceId: true,
          actorName: true,
          details: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          admin: {
            select: {
              email: true,
              roles: { select: { role: { select: { name: true } } } },
            },
          },
        },
      }),
      prisma.adminAuditEvent.count({ where: auditWhere }),
      prisma.adminAuditEvent.count(),
      prisma.adminAuditEvent.count({ where: { adminId: { not: null } } }),
      prisma.adminAuditEvent.count({ where: auditSectionFilters.user }),
      prisma.adminAuditEvent.count({
        where: auditSectionFilters["failed-logins"],
      }),
      prisma.adminAuditEvent.count({
        where: {
          AND: [
            auditSectionFilters.logins,
            { action: { not: { contains: "MFA_PENDING" } } },
          ],
        },
      }),
      prisma.adminAuditEvent.count({
        where: { action: { contains: "MFA_PENDING" } },
      }),
      prisma.adminAuditEvent.count({ where: auditSectionFilters.security }),
    ]);
    const hasNext = eventsWithExtra.length > 100;
    const events = eventsWithExtra.slice(0, 100);
    auditPagination = {
      page,
      total: matchingCount,
      hasNext: hasNext && page < 1000,
    };
    cards = [
      { label: "All audit events", value: allEventsCount, tone: "blue" },
      { label: "Admin activity", value: adminEventsCount, tone: "green" },
      { label: "User activity", value: userEventsCount, tone: "blue" },
      { label: "Failed logins", value: failedLoginsCount, tone: "yellow" },
      { label: "Security events", value: securityEventsCount, tone: "yellow" },
    ];
    auditOutcomeSlices = [
      {
        label: "Successful sign-ins",
        count: successfulLoginsCount,
        color: "#10b981",
      },
      {
        label: "Failed sign-ins",
        count: failedLoginsCount,
        color: "#ef4444",
      },
      {
        label: "MFA challenges",
        count: mfaChallengesCount,
        color: "#f59e0b",
      },
    ].filter((slice) => slice.count > 0);
    if (section === "overview") {
      const monthRanges = Array.from({ length: 6 }, (_, index) => {
        const monthStart = new Date(
          Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5 + index, 1),
        );
        return {
          monthStart,
          nextMonthStart: new Date(
            Date.UTC(
              monthStart.getUTCFullYear(),
              monthStart.getUTCMonth() + 1,
              1,
            ),
          ),
        };
      });
      const [monthlyBars, topActions] = await Promise.all([
        Promise.all(
          monthRanges.map(async ({ monthStart, nextMonthStart }) => ({
            label: new Intl.DateTimeFormat("en-RW", {
              month: "short",
              timeZone: "Africa/Kigali",
            }).format(monthStart),
            value: await prisma.adminAuditEvent.count({
              where: {
                createdAt: { gte: monthStart, lt: nextMonthStart },
              },
            }),
            color: "#1768ac",
          })),
        ),
        prisma.adminAuditEvent.groupBy({
          by: ["action"],
          _count: { _all: true },
          orderBy: { _count: { action: "desc" } },
          take: 8,
        }),
      ]);
      auditMonthlyBars = monthlyBars;
      reportBars = topActions.map((group, index) => ({
        label: group.action.replaceAll("_", " "),
        value: group._count._all,
        color: [
          "#1768ac",
          "#10b981",
          "#f59e0b",
          "#ef4444",
          "#8b5cf6",
          "#06b6d4",
          "#64748b",
          "#94a3b8",
        ][index]!,
      }));
    }
    rows = events.map((event) => ({
      id: event.id,
      name: event.actorName ?? event.admin?.email ?? "Unknown user",
      detail: [event.resourceType, event.resourceId]
        .filter(Boolean)
        .join(" · ") || "System-level activity",
      status: event.action,
      updated: event.createdAt.toISOString(),
      auditRole: getAuditActorRole(event),
      auditAction: event.action,
      auditDetails:
        event.details == null
          ? undefined
          : JSON.stringify(redactAuditDetails(event.details), null, 2),
      ipAddress: event.ipAddress,
      device: getAuditDeviceLabel(event.userAgent),
      location: "Unavailable",
    }));
    const sectionDescriptions: Record<string, string> = {
      overview:
        "Recent user and administrator activity, authentication outcomes, and security-sensitive changes.",
      user: "Registration, sign-in, and support activity performed by non-admin ILS accounts.",
      admin: "Administrator actions and changes recorded across ILS modules.",
      seller: "Seller account activity and administrator actions on seller records.",
      agent: "Agent account activity and administrator actions on agent records.",
      customer: "Customer account activity and administrator actions on customer records.",
      logins: "Successful and challenged sign-in events. Failed attempts are available in their own section.",
      "failed-logins":
        "Rejected credentials, blocked account sign-ins, and failed authenticator codes.",
      "ip-addresses":
        "Audit events with a recorded client IP address. Location is not inferred unless a trusted source provides it.",
      security:
        "Authentication failures, MFA activity, session revocations, and other security events.",
      permissions:
        "Administrator role creation, assignments, and permission changes.",
    };
    description =
      sectionDescriptions[section] ??
      "Security and activity events recorded by ILS.";
    if (section === "overview") {
      reportSlices = [
        {
          label: "Admin activity",
          count: adminEventsCount,
          color: "#1768ac",
        },
        {
          label: "User activity",
          count: userEventsCount,
          color: "#10b981",
        },
        {
          label: "System / other",
          count: Math.max(
            0,
            allEventsCount - adminEventsCount - userEventsCount,
          ),
          color: "#64748b",
        },
      ].filter((slice) => slice.count > 0);
    }
  } else {
    if (reportDateError || !dateRange) {
      description = "Choose a valid date range. The start date must not be after the end date.";
    } else {
      const range = { createdAt: dateRange };
      const colors = ["#1768ac", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#94a3b8"];
      const statusColors: Record<string, string> = {
        APPROVED: "#10b981",
        COMPLETED: "#10b981",
        VERIFIED: "#10b981",
        PENDING: "#f59e0b",
        IN_PROGRESS: "#1768ac",
        REJECTED: "#ef4444",
        FAILED: "#ef4444",
        CANCELLED: "#94a3b8",
        SUSPENDED: "#8b5cf6",
      };
      const reportName = section || "general";
      if (reportName === "listings") {
        const groups = await prisma.listing.groupBy({
          by: ["status"],
          where: range,
          _count: { _all: true },
        });
        const total = groups.reduce((sum, group) => sum + group._count._all, 0);
        cards = [{ label: "Listings created", value: total, tone: "blue" }];
        reportSlices = groups.map((group) => ({
          label: group.status.replaceAll("_", " "),
          count: group._count._all,
          color: statusColors[group.status] ?? colors[0],
        }));
        rows = groups.map((group) => ({
          id: group.status,
          name: group.status.replaceAll("_", " "),
          detail: "Listings created in selected period",
          status: String(group._count._all),
          updated: "",
        }));
      } else if (reportName === "sellers") {
        const groups = await prisma.marketplaceUser.groupBy({
          by: ["sellerStatus"],
          where: { role: "SELLER", ...range },
          _count: { _all: true },
        });
        const total = groups.reduce((sum, group) => sum + group._count._all, 0);
        cards = [{ label: "Sellers registered", value: total, tone: "blue" }];
        reportSlices = groups.map((group) => ({
          label: group.sellerStatus?.replaceAll("_", " ") ?? "Unreviewed",
          count: group._count._all,
          color: statusColors[group.sellerStatus ?? ""] ?? colors[0],
        }));
        rows = groups.map((group) => ({
          id: group.sellerStatus ?? "UNREVIEWED",
          name: group.sellerStatus?.replaceAll("_", " ") ?? "Unreviewed",
          detail: "Seller registrations in selected period",
          status: String(group._count._all),
          updated: "",
        }));
      } else if (reportName === "agents") {
        const groups = await prisma.agent.groupBy({
          by: ["status"],
          where: range,
          _count: { _all: true },
        });
        const total = groups.reduce((sum, group) => sum + group._count._all, 0);
        cards = [{ label: "Agents registered", value: total, tone: "blue" }];
        reportSlices = groups.map((group) => ({
          label: group.status.replaceAll("_", " "),
          count: group._count._all,
          color: statusColors[group.status] ?? colors[0],
        }));
        rows = groups.map((group) => ({
          id: group.status,
          name: group.status.replaceAll("_", " "),
          detail: "Agent registrations in selected period",
          status: String(group._count._all),
          updated: "",
        }));
      } else if (reportName === "customers") {
        const groups = await prisma.marketplaceUser.groupBy({
          by: ["province"],
          where: { role: "CUSTOMER", ...range },
          _count: { _all: true },
          orderBy: { _count: { province: "desc" } },
          take: 10,
        });
        const total = groups.reduce((sum, group) => sum + group._count._all, 0);
        cards = [{ label: "Customers registered", value: total, tone: "blue" }];
        reportBars = groups.map((group, index) => ({
          label: group.province ?? "Not provided",
          value: group._count._all,
          color: colors[index % colors.length],
        }));
        rows = groups.map((group) => ({
          id: group.province ?? "NOT_PROVIDED",
          name: group.province ?? "Location not provided",
          detail: "Customer registrations",
          status: String(group._count._all),
          updated: "",
        }));
      } else if (reportName === "sales" || reportName === "rentals") {
        const transactionType =
          reportName === "sales" ? ("SALE" as const) : ("RENT" as const);
        const where = { ...range, transactionType };
        const [groups, records, completed] = await Promise.all([
          prisma.propertyTransaction.groupBy({
            by: ["status"],
            where,
            _count: { _all: true },
          }),
          prisma.propertyTransaction.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              amount: true,
              status: true,
              createdAt: true,
              listing: { select: { title: true } },
            },
          }),
          prisma.propertyTransaction.count({ where: { ...where, status: "COMPLETED" } }),
        ]);
        cards = [
          { label: `${reportName === "sales" ? "Sales" : "Rentals"} recorded`, value: records.length, tone: "blue" },
          { label: "Completed", value: completed, tone: "green" },
        ];
        reportSlices = groups.map((group) => ({
          label: group.status.replaceAll("_", " "),
          count: group._count._all,
          color: statusColors[group.status] ?? colors[0],
        }));
        rows = records.map((record) => ({
          id: record.id,
          name: record.listing.title,
          detail: `RWF ${Number(record.amount).toLocaleString("en-RW")}`,
          status: record.status.replaceAll("_", " "),
          updated: record.createdAt.toISOString(),
        }));
      } else if (reportName === "payments" || reportName === "revenue") {
        const [groups, records, completed] = await Promise.all([
          prisma.payment.groupBy({
            by: ["status"],
            where: range,
            _count: { _all: true },
          }),
          prisma.payment.findMany({
            where: range,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              amount: true,
              purpose: true,
              status: true,
              createdAt: true,
            },
          }),
          prisma.payment.aggregate({
            where: { ...range, status: "COMPLETED" },
            _sum: { amount: true },
          }),
        ]);
        cards = [
          { label: "Payment records", value: records.length, tone: "blue" },
          { label: "Completed amount", value: `RWF ${Number(completed._sum.amount ?? 0).toLocaleString("en-RW")}`, tone: "green" },
        ];
        reportSlices = groups.map((group) => ({
          label: group.status.replaceAll("_", " "),
          count: group._count._all,
          color: statusColors[group.status] ?? colors[0],
        }));
        rows = records.map((record) => ({
          id: record.id,
          name: `RWF ${Number(record.amount).toLocaleString("en-RW")}`,
          detail: record.purpose.replaceAll("_", " "),
          status: record.status.replaceAll("_", " "),
          updated: record.createdAt.toISOString(),
        }));
      } else if (reportName === "commission") {
        const groups = await prisma.agentCommission.groupBy({
          by: ["status"],
          where: range,
          _count: { _all: true },
          _sum: { amount: true },
        });
        cards = groups.map((group) => ({
          label: `${group.status.replaceAll("_", " ")} commissions`,
          value: `RWF ${Number(group._sum.amount ?? 0).toLocaleString("en-RW")}`,
          tone: group.status === "PAID" ? "green" : "yellow",
        }));
        reportSlices = groups.map((group) => ({
          label: group.status.replaceAll("_", " "),
          count: group._count._all,
          color: statusColors[group.status] ?? colors[0],
        }));
        rows = groups.map((group) => ({
          id: group.status,
          name: group.status.replaceAll("_", " "),
          detail: `RWF ${Number(group._sum.amount ?? 0).toLocaleString("en-RW")}`,
          status: String(group._count._all),
          updated: "",
        }));
      } else if (reportName === "location") {
        const groups = await prisma.listing.groupBy({
          by: ["location"],
          where: range,
          _count: { _all: true },
          orderBy: { _count: { location: "desc" } },
          take: 10,
        });
        reportBars = groups.map((group, index) => ({
          label: group.location ?? "Not provided",
          value: group._count._all,
          color: colors[index % colors.length],
        }));
        rows = groups.map((group) => ({
          id: group.location ?? "NOT_PROVIDED",
          name: group.location ?? "Location not provided",
          detail: "Listings created",
          status: String(group._count._all),
          updated: "",
        }));
      } else {
        const [listings, sellers, agents, customers, transactions, payments] =
          await Promise.all([
            prisma.listing.count({ where: range }),
            prisma.marketplaceUser.count({ where: { role: "SELLER", ...range } }),
            prisma.agent.count({ where: range }),
            prisma.marketplaceUser.count({ where: { role: "CUSTOMER", ...range } }),
            prisma.propertyTransaction.count({ where: range }),
            prisma.payment.count({ where: { ...range, status: "COMPLETED" } }),
          ]);
        cards = [
          { label: "Listings", value: listings, tone: "blue" },
          { label: "Sellers", value: sellers, tone: "green" },
          { label: "Agents", value: agents, tone: "yellow" },
          { label: "Customers", value: customers, tone: "blue" },
          { label: "Transactions", value: transactions, tone: "yellow" },
          { label: "Completed payments", value: payments, tone: "green" },
        ];
      }
      description = `Persisted ILS report from ${reportFromValue} through ${reportToValue}.`;
    }
  }

  const kycTitles: Record<string, string> = {
    overview: "KYC Overview",
    all: "All KYC Records",
    pending: "Pending Verification",
    verified: "Verified Accounts",
    rejected: "Rejected KYC",
    control: "KYC Control",
    audit: "KYC Audit",
  };
  const title =
    module === "staff"
      ? {
          overview: "Admin Overview",
          admins: "All Admins",
          "add-admin": "Add Admin",
          roles: "Admin Roles",
          "staff-accounts": "Staff Accounts",
          permissions: "Permissions",
          "access-control": "Access Control",
          sessions: "Login Sessions",
        }[section] ?? "Admin & Staff Management"
      : module === "kyc"
      ? kycTitles[section || "all"] ?? "KYC Management"
      : module === "audit"
        ? {
            overview: "System Audit Overview",
            user: "User Activity",
            admin: "Admin Activity",
            seller: "Seller Activity",
            agent: "Agent Activity",
            customer: "Customer Activity",
            logins: "Login History",
            "failed-logins": "Failed Login Attempts",
            "ip-addresses": "IP Address Logs",
            security: "Security Events",
            permissions: "Permission Changes",
          }[section] ?? "Audit & Security"
      : module === "settings"
        ? {
            general: "General Settings",
            branding: "Branding Settings",
            contact: "Contact Settings",
            "support-options": "WhatsApp Support",
            payment: "Payment Settings",
            fees: "Fee Settings",
            roles: "Role Management",
            permissions: "Permission Settings",
            security: "Security Settings",
            "two-factor": "Two-Factor Authentication",
            retention: "Data Retention",
            datetime: "Date & Time Settings",
            location: "Location Settings",
            notifications: "Notification Settings",
          }[section] ?? "System Settings"
      : section && section !== "overview"
        ? `${config.title} · ${section.replaceAll("-", " ")}`
        : config.title;

  return (
    <AdminShell
      active={config.active}
      currentSubsection={section || (module === "reports" ? "general" : "all")}
      adminName={admin.name}
      breadcrumb={`ILS Admin / ${config.title}`}
      title={title}
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>
        </div>
        {module === "customers" || module === "kyc" ? (
          <Link
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            href="/admin"
          >
            Back to overview
          </Link>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <AdminStatCard
            icon="home"
            key={card.label}
            label={card.label}
            tone={card.tone}
            value={card.value}
          />
        ))}
      </div>

      {module === "audit" && section === "overview" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h2 className="text-base font-bold text-slate-900">
                Monthly audit activity
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                All recorded audit events over the last six months
              </p>
            </div>
            {auditMonthlyBars.length ? (
              <AdminBarChart items={auditMonthlyBars} />
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                No audit events have been recorded yet.
              </p>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                Activity by actor group
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Full-history counts; unclassified events are shown as System / other
              </p>
            </div>
            {reportSlices.length ? (
              <AdminDonutChart
                centerLabel="audit events"
                slices={reportSlices}
              />
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                No audit events have been recorded yet.
              </p>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h2 className="text-base font-bold text-slate-900">
                Authentication outcomes
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Recorded successful sign-ins, failed attempts, and MFA challenges
              </p>
            </div>
            {auditOutcomeSlices.length ? (
              <AdminDonutChart
                centerLabel="sign-ins"
                slices={auditOutcomeSlices}
              />
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                No authentication events have been recorded yet.
              </p>
            )}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                Most common action types
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Top action types across all recorded audit events
              </p>
            </div>
            {reportBars.length ? (
              <AdminBarChart items={reportBars} />
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                No audit events have been recorded yet.
              </p>
            )}
          </section>
        </div>
      ) : null}

      {module === "kyc" && section === "overview" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                KYC verification status
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Current status across all submitted identity records
              </p>
            </div>
            <AdminDonutChart
              centerLabel="KYC records"
              slices={kycStatusSlices}
            />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                KYC records by account type
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Sellers, agents, customers, and unlinked records
              </p>
            </div>
            <AdminBarChart items={kycAccountTypeBars} />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6">
            <div className="mb-6">
              <h3 className="text-base font-bold text-slate-900">
                Linked account activity
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Active, inactive, and unlinked KYC accounts
              </p>
            </div>
            <AdminDonutChart
              centerLabel="accounts"
              slices={kycAccountStatusSlices}
            />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_8px_rgba(15,48,81,0.04)] sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">
                Monthly KYC submissions
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                By account type over the last six months
              </p>
            </div>
            <AdminGroupedBarChart
              items={kycMonthlyItems}
              series={kycMonthlySeries}
            />
          </section>
        </div>
      ) : null}

      {module !== "reports" ? (
        <section className="mt-6">
          {module === "payments" ? <ManualPaymentForm /> : null}
          {module === "payments" ? <ManualTransactionForm /> : null}
          {module !== "settings" &&
          (module !== "staff" ||
            section === "admins" ||
            section === "staff-accounts") ? (
            <SearchForm query={search} section={section} />
          ) : null}
          {module !== "settings" && module !== "staff" ? (
            <Table module={module} rows={rows} section={section} />
          ) : null}
          {module === "audit" && auditPagination ? (
            <nav
              aria-label="Audit pagination"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"
            >
              <p>
                {auditPagination.total === 0
                  ? "No audit records"
                  : `Showing ${(auditPagination.page - 1) * 100 + 1}–${Math.min(
                      auditPagination.page * 100,
                      auditPagination.total,
                    )} of ${auditPagination.total}`}
              </p>
              <div className="flex gap-2">
                {auditPagination.page > 1 ? (
                  <Link
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold hover:bg-slate-50"
                    href={auditPageHref(
                      section,
                      search,
                      auditPagination.page - 1,
                    )}
                  >
                    Previous
                  </Link>
                ) : null}
                {auditPagination.hasNext ? (
                  <Link
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold hover:bg-slate-50"
                    href={auditPageHref(
                      section,
                      search,
                      auditPagination.page + 1,
                    )}
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </nav>
          ) : null}
          {module === "staff" && staffAccessData ? (
            <StaffAccessManager
              currentAdminId={staffAccessData.currentAdminId}
              isSuperAdmin={staffAccessData.isSuperAdmin}
              permissions={staffAccessData.permissions}
              roles={staffAccessData.roles}
              section={section}
              sessions={staffAccessData.sessions}
              staff={staffAccessData.admins}
              recentEvents={staffAccessData.recentEvents}
              overviewCharts={staffAccessData.overviewCharts}
            />
          ) : null}
          {module === "payments" ? (
            <div className="mt-7">
              <h3 className="mb-3 text-base font-bold text-slate-900">
                Property transactions
              </h3>
              <Table module="payments" rows={transactionRows} />
            </div>
          ) : null}
          {module === "settings" && settingsFormValues ? (
            <SystemSettingsForm
              initial={settingsFormValues}
              section={section}
              mfaEncryptionReady={mfaEncryptionReady}
              mfaAdminCounts={mfaAdminCounts}
              initialPaymentAccounts={paymentAccountState.accounts}
              paymentAccountEncryptionReady={paymentAccountState.encryptionReady}
              paymentAccountsWarning={paymentAccountState.warning}
              key={section}
            />
          ) : null}
        </section>
      ) : (
        <section className="mt-6">
          <ReportDateFilter
            from={reportFromValue}
            section={section || "general"}
            to={reportToValue}
          />
          {reportDateError ? (
            <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {description}
            </p>
          ) : null}
          {reportSlices.length || reportBars.length ? (
            <div className="mb-6 grid gap-5 xl:grid-cols-2">
              {reportSlices.length ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <AdminDonutChart centerLabel="records" slices={reportSlices} />
                </div>
              ) : null}
              {reportBars.length ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <AdminBarChart items={reportBars} />
                </div>
              ) : null}
            </div>
          ) : null}
          <ReportTable rows={rows} />
        </section>
      )}
    </AdminShell>
  );
}

export default function AdminModuleRoute(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-7xl px-4 py-10 text-sm text-slate-500">
          Loading admin page…
        </main>
      }
    >
      <AdminModulePage {...props} />
    </Suspense>
  );
}
