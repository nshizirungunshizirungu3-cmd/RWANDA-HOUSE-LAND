import Link from "next/link";
import AdminShell from "./admin-shell";
import AdminStatCard from "./admin-stat-card";
import { AdminDonutChart, AdminGroupedBarChart, AdminBarChart } from "./admin-charts";
import ViewRecordLink from "./view-record-link";
import { getPrisma } from "@/lib/prisma";
import {
  pingMongo,
  saveMongoMonitoringSnapshot,
} from "@/lib/mongo";
import {
  countMongoSupportMessages,
  countMongoSupportThreads,
  findMongoSupportMessages,
  findMongoSupportThreads,
} from "@/lib/mongo-support";

const sectionLabels: Record<string, string> = {
  overview: "Monitoring Overview",
  growth: "Data Growth",
  database: "Database Health",
  api: "API Activity",
  roles: "Role Usage",
  providers: "Providers & Integrations",
  sessions: "Active Sessions",
  security: "Security Events",
  email: "Email Delivery",
  support: "Support Health",
  listings: "Listing Operations",
  data: "Data Health",
  logs: "System Logs",
};

const sectionDescriptions: Record<string, string> = {
  overview: "Live operational summary from database records and recent system activity.",
  growth: "Monthly database growth for accounts, listings, inquiries, transactions, and audit events.",
  database: "Database connectivity and live record-volume health from the primary PostgreSQL database.",
  api: "Recorded API and mutation activity. This view is based on persisted audit events, not a separate HTTP telemetry service.",
  roles: "Which account roles generated the most persisted system activity.",
  providers: "Configuration health for database, storage, email, and external integrations. Credentials are never displayed.",
  sessions: "Active signed-in sessions across Super Admin, staff, Agent, Seller, and Customer accounts.",
  security: "Failed logins, MFA events, blocked access, revoked sessions, and security-related audit activity.",
  email: "Support email delivery attempts and messages that require administrator review.",
  support: "Open support conversations, active conversations, and unresolved customer or staff requests.",
  listings: "Listing approvals, rejections, suspended products, and operational status counts.",
  data: "Database-backed account, listing, inquiry, transaction, and support record totals.",
  logs: "Recent audit events with actor, action, timestamp, IP address, and browser details.",
};

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Kigali",
  }).format(value);
}

async function measurePostgresHealth() {
  try {
    const started = Date.now();
    await getPrisma().$queryRaw`SELECT 1`;
    return {
      databaseHealth: "Connected" as const,
      databaseLatency: Date.now() - started,
    };
  } catch {
    return { databaseHealth: "Unavailable" as const, databaseLatency: 0 };
  }
}

export default async function SystemMonitoringManagement({
  adminName,
  section,
  searchQuery,
}: {
  adminName: string;
  section: string;
  searchQuery: string;
}) {
  const prisma = getPrisma();
  const currentSection =
    sectionLabels[section] ? section : "overview";
  const now = new Date();
  const search = searchQuery.trim().slice(0, 100);
  const mongoStatus = await pingMongo();

  const [
    adminSessions,
    agentSessions,
    marketplaceSessions,
    adminCount,
    agentCount,
    customerCount,
    sellerCount,
    listingCounts,
    pendingKyc,
    failedSupportEmails,
    openSupportThreads,
    inProgressSupportThreads,
    resolvedSupportThreads,
    inquiryCount,
    transactionCount,
    completedTransactions,
    failedSecurityEvents,
    recentAuditEvents,
  ] = await Promise.all([
    prisma.adminSession.count({ where: { expiresAt: { gt: now } } }),
    prisma.agentSession.count({ where: { expiresAt: { gt: now } } }),
    prisma.marketplaceUserSession.count({ where: { expiresAt: { gt: now } } }),
    prisma.adminUser.count(),
    prisma.agent.count(),
    prisma.marketplaceUser.count({ where: { role: "CUSTOMER" } }),
    prisma.marketplaceUser.count({ where: { role: "SELLER" } }),
    prisma.listing.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.kycRecord.count({ where: { status: "PENDING" } }),
    countMongoSupportMessages({ emailStatus: "FAILED" }),
    countMongoSupportThreads({ status: "OPEN" }),
    countMongoSupportThreads({ status: "IN_PROGRESS" }),
    countMongoSupportThreads({ status: "RESOLVED" }),
    prisma.customerInquiry.count(),
    prisma.propertyTransaction.count(),
    prisma.propertyTransaction.count({ where: { status: "COMPLETED" } }),
    prisma.adminAuditEvent.count({
      where: {
        OR: [
          { action: { contains: "FAILED" } },
          { action: { contains: "BLOCKED" } },
          { action: { contains: "REVOKED" } },
          { action: { contains: "MFA" } },
        ],
      },
    }),
    prisma.adminAuditEvent.findMany({
      where: search
        ? {
            OR: [
              { action: { contains: search, mode: "insensitive" } },
              { actorName: { contains: search, mode: "insensitive" } },
              { resourceType: { contains: search, mode: "insensitive" } },
              { ipAddress: { contains: search, mode: "insensitive" } },
            ],
          }
        : {},
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        publicId: true,
        actorName: true,
        action: true,
        resourceType: true,
        resourceId: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
      },
    }),
  ]);

  const activeSessions =
    adminSessions + agentSessions + marketplaceSessions;
  const listingStatusMap = new Map(
    listingCounts.map((entry) => [entry.status, entry._count._all]),
  );
  const listingPending = listingStatusMap.get("PENDING") ?? 0;
  const listingApproved = listingStatusMap.get("APPROVED") ?? 0;
  const listingRejected = listingStatusMap.get("REJECTED") ?? 0;
  const listingSuspended = listingStatusMap.get("SUSPENDED") ?? 0;
  const listingSold = listingStatusMap.get("SOLD") ?? 0;
  const listingRented = listingStatusMap.get("RENTED") ?? 0;

  const growthStart = new Date(now);
  growthStart.setDate(1);
  growthStart.setHours(0, 0, 0, 0);
  growthStart.setMonth(growthStart.getMonth() - 5);
  const growthMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(growthStart);
    date.setMonth(date.getMonth() + index);
    return {
      date,
      label: new Intl.DateTimeFormat("en", { month: "short" }).format(date),
    };
  });
  const [growthItems, roleEvents, apiEvents] = await Promise.all([
    Promise.all(growthMonths.map(async ({ date, label }) => {
      const nextMonth = new Date(date);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const [accounts, listings, inquiries, transactions, auditEvents] = await Promise.all([
        prisma.marketplaceUser.count({ where: { createdAt: { gte: date, lt: nextMonth } } }),
        prisma.listing.count({ where: { createdAt: { gte: date, lt: nextMonth } } }),
        prisma.customerInquiry.count({ where: { createdAt: { gte: date, lt: nextMonth } } }),
        prisma.propertyTransaction.count({ where: { createdAt: { gte: date, lt: nextMonth } } }),
        prisma.adminAuditEvent.count({ where: { createdAt: { gte: date, lt: nextMonth } } }),
      ]);
      return { label, values: [accounts, listings, inquiries, transactions, auditEvents] };
    })),
    prisma.adminAuditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { action: true, actorName: true, adminId: true, details: true },
    }),
    prisma.adminAuditEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        publicId: true,
        action: true,
        actorName: true,
        resourceType: true,
        resourceId: true,
        ipAddress: true,
        createdAt: true,
      },
    }),
  ]);

  function classifyRole(event: (typeof roleEvents)[number]) {
    const details = event.details;
    if (details && typeof details === "object" && !Array.isArray(details)) {
      const actorRole = "actorRole" in details ? details.actorRole : null;
      if (typeof actorRole === "string") return actorRole;
    }
    if (event.adminId) return "Admin";
    if (/^SELLER_/i.test(event.action)) return "Seller";
    if (/^AGENT_/i.test(event.action)) return "Agent";
    if (/^CUSTOMER_/i.test(event.action)) return "Customer";
    if (/^PUBLIC_|^USER_/i.test(event.action)) return "Guest";
    if (/^SYSTEM_/i.test(event.action)) return "System";
    return "Unclassified";
  }

  const roleUsage = new Map<string, number>();
  roleEvents.forEach((event) => {
    const role = classifyRole(event);
    roleUsage.set(role, (roleUsage.get(role) ?? 0) + 1);
  });
  const roleUsageItems = [...roleUsage.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([label, value], index) => ({
      label,
      value,
      color: ["#0ea5e9", "#8b5cf6", "#10b981", "#f59e0b", "#64748b", "#ef4444"][index % 6],
    }));

  const apiActivityMap = new Map<string, number>();
  apiEvents.forEach((event) => {
    const label = event.resourceType.trim() || "System";
    apiActivityMap.set(label, (apiActivityMap.get(label) ?? 0) + 1);
  });
  const apiActivityItems = [...apiActivityMap.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 10)
    .map(([label, value], index) => ({
      label,
      value,
      color: ["#0ea5e9", "#10b981", "#8b5cf6", "#f59e0b", "#64748b"][index % 5],
    }));

  const { databaseHealth, databaseLatency } = await measurePostgresHealth();

  const databaseUrl = process.env.DATABASE_URL ?? "";
  let databaseProvider = "PostgreSQL";
  let databaseHost = "Not configured";
  try {
    if (databaseUrl) {
      const parsed = new URL(databaseUrl);
      databaseHost = parsed.hostname;
      if (databaseHost.includes("supabase")) databaseProvider = "Supabase PostgreSQL";
      if (databaseHost.includes("neon")) databaseProvider = "Neon PostgreSQL";
      if (databaseHost.includes("amazonaws")) databaseProvider = "Amazon RDS PostgreSQL";
    }
  } catch {
    databaseHost = "Configuration unreadable";
  }

  const r2Configured = Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME,
  );
  const smtpConfigured = Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASSWORD &&
    process.env.SMTP_FROM,
  );
  const resendConfigured = Boolean(
    process.env.RESEND_API_KEY &&
    process.env.RESEND_FROM_EMAIL,
  );

  const cards: {
    label: string;
    value: number | string;
    tone: "blue" | "green" | "yellow";
  }[] =
    currentSection === "growth"
      ? [
          { label: "Accounts created", value: growthItems.reduce((sum, item) => sum + item.values[0], 0), tone: "blue" },
          { label: "Listings created", value: growthItems.reduce((sum, item) => sum + item.values[1], 0), tone: "green" },
          { label: "Inquiries created", value: growthItems.reduce((sum, item) => sum + item.values[2], 0), tone: "yellow" },
          { label: "Transactions created", value: growthItems.reduce((sum, item) => sum + item.values[3], 0), tone: "blue" },
        ]
      : currentSection === "database"
        ? [
            { label: "Database", value: databaseHealth, tone: databaseHealth === "Connected" ? "green" : "yellow" },
            { label: "Query latency", value: `${databaseLatency} ms`, tone: "blue" },
            { label: "Total tables", value: 8, tone: "yellow" },
            { label: "Monitoring provider", value: databaseProvider, tone: "green" },
          ]
      : currentSection === "api"
        ? [
            { label: "Persisted API events", value: apiEvents.length, tone: "blue" },
            { label: "Resource types", value: apiActivityItems.length, tone: "green" },
            { label: "Top resource", value: apiActivityItems[0]?.label ?? "None", tone: "yellow" },
            { label: "Telemetry mode", value: "Audit-based", tone: "blue" },
          ]
      : currentSection === "roles"
        ? [
            { label: "Tracked roles", value: roleUsageItems.length, tone: "blue" },
            { label: "Recorded role events", value: roleEvents.length, tone: "green" },
            { label: "Top role", value: roleUsageItems[0]?.label ?? "None", tone: "yellow" },
            { label: "Activity window", value: "Latest 500", tone: "blue" },
          ]
      : currentSection === "providers"
        ? [
            { label: "Database provider", value: databaseProvider, tone: "green" },
            { label: "MongoDB archive", value: mongoStatus.connected ? "Connected" : mongoStatus.configured ? "Unavailable" : "Missing", tone: mongoStatus.connected ? "green" : "yellow" },
            { label: "Cloud storage", value: r2Configured ? "Configured" : "Missing", tone: r2Configured ? "green" : "yellow" },
            { label: "SMTP email", value: smtpConfigured ? "Configured" : "Missing", tone: smtpConfigured ? "green" : "yellow" },
            { label: "Resend email", value: resendConfigured ? "Configured" : "Missing", tone: resendConfigured ? "green" : "yellow" },
          ]
      : currentSection === "sessions"
      ? [
          { label: "Active sessions", value: activeSessions, tone: "blue" },
          { label: "Admin sessions", value: adminSessions, tone: "green" },
          { label: "Agent sessions", value: agentSessions, tone: "yellow" },
          { label: "Customer & seller sessions", value: marketplaceSessions, tone: "blue" },
        ]
      : currentSection === "security"
        ? [
            { label: "Security events", value: failedSecurityEvents, tone: "yellow" },
            { label: "Active sessions", value: activeSessions, tone: "blue" },
            { label: "Admin accounts", value: adminCount, tone: "green" },
            { label: "Pending KYC", value: pendingKyc, tone: "yellow" },
          ]
        : currentSection === "email"
          ? [
              { label: "Failed support emails", value: failedSupportEmails, tone: "yellow" },
              { label: "Open support threads", value: openSupportThreads, tone: "blue" },
              { label: "In progress", value: inProgressSupportThreads, tone: "green" },
              { label: "Resolved", value: resolvedSupportThreads, tone: "green" },
            ]
          : currentSection === "support"
            ? [
                { label: "Open", value: openSupportThreads, tone: "yellow" },
                { label: "In progress", value: inProgressSupportThreads, tone: "blue" },
                { label: "Resolved", value: resolvedSupportThreads, tone: "green" },
                { label: "Failed email deliveries", value: failedSupportEmails, tone: "yellow" },
              ]
            : currentSection === "listings"
              ? [
                  { label: "Pending approval", value: listingPending, tone: "yellow" },
                  { label: "Approved", value: listingApproved, tone: "green" },
                  { label: "Sold", value: listingSold, tone: "blue" },
                  { label: "Rented", value: listingRented, tone: "blue" },
                ]
              : currentSection === "data"
                ? [
                    { label: "Accounts", value: adminCount + agentCount + customerCount + sellerCount, tone: "blue" },
                    { label: "Listings", value: listingCounts.reduce((sum, entry) => sum + entry._count._all, 0), tone: "green" },
                    { label: "Inquiries", value: inquiryCount, tone: "yellow" },
                    { label: "Transactions", value: transactionCount, tone: "blue" },
                  ]
                : [
                    { label: "Active sessions", value: activeSessions, tone: "blue" },
                    { label: "Open support", value: openSupportThreads, tone: "yellow" },
                    { label: "Failed emails", value: failedSupportEmails, tone: "yellow" },
                    { label: "Security events", value: failedSecurityEvents, tone: "green" },
                  ];

  const securityEvents = currentSection === "security"
    ? await prisma.adminAuditEvent.findMany({
        where: {
          OR: [
            { action: { contains: "FAILED" } },
            { action: { contains: "BLOCKED" } },
            { action: { contains: "REVOKED" } },
            { action: { contains: "MFA" } },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          publicId: true,
          actorName: true,
          action: true,
          resourceType: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
        },
      })
    : [];

  const failedEmailMessages = currentSection === "email"
    ? await findMongoSupportMessages({ emailStatus: "FAILED" }, 20)
    : [];
  const emailThreads = failedEmailMessages.length
    ? await findMongoSupportThreads(
        { id: { $in: failedEmailMessages.map((message) => message.threadId) } },
        { limit: 20 },
      )
    : [];
  const emailThreadsById = new Map(emailThreads.map((thread) => [thread.id, thread]));
  const failedEmails = failedEmailMessages.flatMap((message) => {
    const thread = emailThreadsById.get(message.threadId);
    return thread ? [{ ...message, thread }] : [];
  });

  const supportThreads = currentSection === "support"
    ? await findMongoSupportThreads({}, { limit: 20 })
    : [];

  const listingRows = currentSection === "listings"
    ? await prisma.listing.findMany({
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          publicId: true,
          title: true,
          status: true,
          category: true,
          listingType: true,
          updatedAt: true,
        },
      })
    : [];

  await saveMongoMonitoringSnapshot({
    section: currentSection,
    databaseHealth,
    databaseLatencyMs: databaseLatency,
    databaseProvider,
    mongoHealth: mongoStatus,
    activeSessions,
    openSupportThreads,
    inProgressSupportThreads,
    resolvedSupportThreads,
    failedSupportEmails,
    failedSecurityEvents,
    pendingKyc,
    accountCounts: {
      admin: adminCount,
      agent: agentCount,
      customer: customerCount,
      seller: sellerCount,
    },
    listingStatusCounts: Object.fromEntries(listingCounts.map((entry) => [entry.status, entry._count._all])),
    growthItems,
  });

  const title = sectionLabels[currentSection] ?? "System Monitoring";

  return (
    <AdminShell
      active="monitoring"
      adminName={adminName}
      breadcrumb="ILS Admin / System Monitoring"
      currentSubsection={currentSection}
      title={title}
    >
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          {sectionDescriptions[currentSection]}
        </p>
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

      {currentSection === "overview" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Active account sessions</h3>
            <p className="mt-1 text-xs text-slate-500">Sessions with an expiry time later than now.</p>
            <div className="mt-5">
              <AdminDonutChart
                centerLabel="Sessions"
                slices={[
                  { label: "Admin", count: adminSessions, color: "#0ea5e9" },
                  { label: "Agent", count: agentSessions, color: "#8b5cf6" },
                  { label: "Marketplace", count: marketplaceSessions, color: "#10b981" },
                ]}
              />
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Support and security health</h3>
            <p className="mt-1 text-xs text-slate-500">Operational queues that need monitoring.</p>
            <div className="mt-5">
              <AdminDonutChart
                centerLabel="Items"
                slices={[
                  { label: "Open support", count: openSupportThreads, color: "#f59e0b" },
                  { label: "Failed emails", count: failedSupportEmails, color: "#ef4444" },
                  { label: "Security events", count: failedSecurityEvents, color: "#64748b" },
                  { label: "Pending KYC", count: pendingKyc, color: "#0ea5e9" },
                ]}
              />
            </div>
          </article>
        </div>
      ) : null}

      {currentSection === "growth" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
            <div className="mb-5">
              <h3 className="text-base font-bold text-slate-900">Database growth over six months</h3>
              <p className="mt-1 text-xs text-slate-500">New records created by month. This shows real database activity, not projected traffic.</p>
            </div>
            <AdminGroupedBarChart
              items={growthItems}
              series={[
                { label: "Accounts", color: "#0ea5e9" },
                { label: "Listings", color: "#10b981" },
                { label: "Inquiries", color: "#f59e0b" },
                { label: "Transactions", color: "#8b5cf6" },
                { label: "Audit events", color: "#64748b" },
              ]}
            />
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
            <h3 className="text-base font-bold text-slate-900">Monthly audit activity</h3>
            <p className="mt-1 text-xs text-slate-500">Security and operational audit events recorded in the database.</p>
            <div className="mt-5">
              <AdminBarChart items={growthItems.map((item, index) => ({
                label: item.label,
                value: item.values[4],
                color: index === growthItems.length - 1 ? "#075d91" : "#38bdf8",
              }))} />
            </div>
          </article>
        </div>
      ) : null}

      {currentSection === "database" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Primary database</h3>
            <dl className="mt-4 grid gap-3 text-sm">
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3"><dt className="text-slate-500">Status</dt><dd className={`font-bold ${databaseHealth === "Connected" ? "text-emerald-700" : "text-rose-700"}`}>{databaseHealth}</dd></div>
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3"><dt className="text-slate-500">Provider</dt><dd className="font-semibold text-slate-800">{databaseProvider}</dd></div>
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3"><dt className="text-slate-500">Host</dt><dd className="max-w-[65%] truncate font-mono text-xs text-slate-700">{databaseHost}</dd></div>
              <div className="flex items-center justify-between gap-4"><dt className="text-slate-500">Health query</dt><dd className="font-semibold text-slate-800">{databaseLatency} ms</dd></div>
            </dl>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Live record volume</h3>
            <p className="mt-1 text-xs text-slate-500">Counts fetched directly from PostgreSQL.</p>
            <div className="mt-5">
              <AdminDonutChart
                centerLabel="Records"
                slices={[
                  { label: "Accounts", count: adminCount + agentCount + customerCount + sellerCount, color: "#0ea5e9" },
                  { label: "Listings", count: listingCounts.reduce((sum, entry) => sum + entry._count._all, 0), color: "#10b981" },
                  { label: "Inquiries", count: inquiryCount, color: "#f59e0b" },
                  { label: "Transactions", count: transactionCount, color: "#8b5cf6" },
                  { label: "Support threads", count: openSupportThreads + inProgressSupportThreads + resolvedSupportThreads, color: "#64748b" },
                ]}
              />
            </div>
          </article>
        </div>
      ) : null}

      {currentSection === "api" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Recorded resource activity</h3>
            <p className="mt-1 text-xs text-slate-500">The latest audit events grouped by affected resource.</p>
            <div className="mt-5">
              {apiActivityItems.length ? (
                <AdminBarChart items={apiActivityItems} />
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">No persisted API activity is available.</p>
              )}
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Latest recorded mutations</h3>
            <p className="mt-1 text-xs text-slate-500">No live endpoint latency is available until HTTP telemetry is added.</p>
            <div className="mt-4 max-h-96 overflow-auto">
              {apiEvents.length ? (
                <ul className="divide-y divide-slate-100">
                  {apiEvents.slice(0, 20).map((event) => (
                    <li className="py-3" key={event.id}>
                      <p className="text-sm font-semibold text-slate-800">{event.action.replaceAll("_", " ")}</p>
                      <p className="mt-1 text-xs text-slate-500">{event.resourceType}{event.resourceId ? ` · ${event.resourceId}` : ""}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{formatDate(event.createdAt)} · {event.ipAddress ?? "IP unavailable"}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">No API activity recorded yet.</p>
              )}
            </div>
          </article>
        </div>
      ) : null}

      {currentSection === "roles" ? (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Role activity usage</h3>
            <p className="mt-1 text-xs text-slate-500">Based on the latest 500 persisted audit events.</p>
            <div className="mt-5">
              {roleUsageItems.length ? (
                <AdminBarChart items={roleUsageItems} />
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">No role activity is recorded yet.</p>
              )}
            </div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-base font-bold text-slate-900">Role distribution</h3>
            <p className="mt-1 text-xs text-slate-500">Each slice represents persisted events attributed to a role.</p>
            <div className="mt-5">
              <AdminDonutChart
                centerLabel="Events"
                slices={roleUsageItems.map((item) => ({
                  label: item.label,
                  count: item.value,
                  color: item.color,
                }))}
              />
            </div>
          </article>
        </div>
      ) : null}

      {currentSection === "providers" ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["PostgreSQL / Database", databaseProvider, databaseHealth, databaseHealth === "Connected" ? "Operational" : "Unavailable"],
            ["MongoDB", "Archive & monitoring snapshots", mongoStatus.connected ? "Connected" : mongoStatus.configured ? "Unavailable" : "Missing URI", mongoStatus.connected ? "Operational" : "Needs configuration"],
            ["Cloudflare R2", "Object storage", r2Configured ? "Configured" : "Missing configuration", r2Configured ? "Operational" : "Needs configuration"],
            ["SMTP", "Password and system email", smtpConfigured ? "Configured" : "Missing configuration", smtpConfigured ? "Operational" : "Needs configuration"],
            ["Resend", "Support email delivery", resendConfigured ? "Configured" : "Missing configuration", resendConfigured ? "Operational" : "Optional / not configured"],
          ].map(([name, provider, detail, state]) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={String(name)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{String(name)}</p><p className="mt-2 truncate text-sm font-bold text-slate-900">{String(provider)}</p></div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${state === "Operational" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>{String(detail)}</span>
              </div>
              <p className="mt-4 text-xs text-slate-500">{String(state)}</p>
            </article>
          ))}
        </div>
      ) : null}

      {currentSection === "sessions" ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            ["Super Admin / Staff", adminSessions, "AdminSession"],
            ["Agents", agentSessions, "AgentSession"],
            ["Customers / Sellers", marketplaceSessions, "MarketplaceUserSession"],
          ].map(([label, count, model]) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={String(model)}>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{String(model)}</p>
              <p className="mt-2 text-3xl font-bold text-[#092f57]">{String(count)}</p>
              <p className="mt-1 text-sm text-slate-600">{String(label)}</p>
            </article>
          ))}
        </div>
      ) : null}

      {currentSection === "security" ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-base font-bold text-slate-900">Recent security events</h3>
          </div>
          {securityEvents.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Resource</th><th className="px-4 py-3">IP</th><th className="px-4 py-3">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {securityEvents.map((event) => (
                    <tr key={event.id}>
                      <td className="px-4 py-3 text-slate-600">{formatDate(event.createdAt)}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{event.actorName ?? "System"}</td>
                      <td className="px-4 py-3 text-slate-600">{event.action.replaceAll("_", " ")}</td>
                      <td className="px-4 py-3 text-slate-600">{event.resourceType}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{event.ipAddress ?? "—"}</td>
                      <td className="px-4 py-3"><ViewRecordLink href={`/admin/audit/${encodeURIComponent(event.id)}`} label="security event" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-10 text-center text-sm text-slate-500">No security events match current records.</p>}
        </section>
      ) : null}

      {currentSection === "email" ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-base font-bold text-slate-900">Failed email deliveries</h3></div>
          {failedEmails.length ? (
            <ul className="divide-y divide-slate-100">
              {failedEmails.map((message) => (
                <li className="flex flex-wrap items-start justify-between gap-3 px-5 py-4" key={message.id}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">{message.thread.subject}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">{message.emailError ?? "Email delivery failed"}</p>
                  </div>
                  <time className="text-xs text-slate-400">{formatDate(message.createdAt)}</time>
                  <Link className="rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800" href="/admin/messages">View support</Link>
                </li>
              ))}
            </ul>
          ) : <p className="px-5 py-10 text-center text-sm text-slate-500">No failed support email deliveries.</p>}
        </section>
      ) : null}

      {currentSection === "support" ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-base font-bold text-slate-900">Latest support threads</h3></div>
          {supportThreads.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Thread</th><th className="px-4 py-3">Channel</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {supportThreads.map((thread) => (
                    <tr key={thread.id}><td className="px-4 py-3"><p className="font-semibold text-slate-800">{thread.subject}</p><p className="text-xs text-slate-400">{thread.publicId}</p></td><td className="px-4 py-3 text-slate-600">{thread.channel}</td><td className="px-4 py-3 text-slate-600">{thread.status.replaceAll("_", " ")}</td><td className="px-4 py-3 text-slate-600">{formatDate(thread.updatedAt)}</td><td className="px-4 py-3"><Link className="rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800" href="/admin/messages">View</Link></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-10 text-center text-sm text-slate-500">No support threads are recorded.</p>}
        </section>
      ) : null}

      {currentSection === "listings" ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-base font-bold text-slate-900">Recent listing operations</h3></div>
          {listingRows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Listing</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {listingRows.map((listing) => (
                    <tr key={listing.id}><td className="px-4 py-3"><p className="font-semibold text-slate-800">{listing.title}</p><p className="text-xs text-slate-400">{listing.publicId}</p></td><td className="px-4 py-3 text-slate-600">{listing.category ?? "—"}</td><td className="px-4 py-3 text-slate-600">{listing.listingType ?? "—"}</td><td className="px-4 py-3 text-slate-600">{listing.status}</td><td className="px-4 py-3 text-slate-600">{formatDate(listing.updatedAt)}</td><td className="px-4 py-3"><ViewRecordLink href={`/admin/listings/${encodeURIComponent(listing.id)}`} label="listing" /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-10 text-center text-sm text-slate-500">No listing operations are recorded.</p>}
        </section>
      ) : null}

      {currentSection === "data" ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Super Admin / staff", adminCount],
            ["Agents", agentCount],
            ["Customers", customerCount],
            ["Sellers", sellerCount],
            ["Pending KYC", pendingKyc],
            ["Completed transactions", completedTransactions],
            ["Rejected listings", listingRejected],
            ["Suspended listings", listingSuspended],
            ["Support threads", openSupportThreads + inProgressSupportThreads + resolvedSupportThreads],
          ].map(([label, count]) => (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={String(label)}>
              <p className="text-sm text-slate-500">{String(label)}</p>
              <p className="mt-2 text-2xl font-bold text-[#092f57]">{String(count)}</p>
            </article>
          ))}
        </div>
      ) : null}

      {(currentSection === "logs" || currentSection === "overview") ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div><h3 className="text-base font-bold text-slate-900">{currentSection === "logs" ? "System audit logs" : "Recent system activity"}</h3><p className="mt-1 text-xs text-slate-500">Newest database audit events.</p></div>
            {currentSection === "logs" ? (
              <form action="/admin/monitoring" className="flex gap-2" method="get">
                <input name="section" type="hidden" value="logs" />
                <input className="h-9 rounded-lg border border-slate-300 px-3 text-sm" defaultValue={search} name="q" placeholder="Search logs" />
                <button className="h-9 rounded-lg bg-[#073b70] px-3 text-xs font-semibold text-white" type="submit">Search</button>
              </form>
            ) : null}
          </div>
          {recentAuditEvents.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Resource</th><th className="px-4 py-3">IP</th><th className="px-4 py-3">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {recentAuditEvents.map((event) => (
                    <tr key={event.id}><td className="px-4 py-3 text-slate-600">{formatDate(event.createdAt)}</td><td className="px-4 py-3 font-semibold text-slate-800">{event.actorName ?? "System"}</td><td className="px-4 py-3 text-slate-600">{event.action.replaceAll("_", " ")}</td><td className="px-4 py-3 text-slate-600">{event.resourceType}</td><td className="px-4 py-3 font-mono text-xs text-slate-600">{event.ipAddress ?? "—"}</td><td className="px-4 py-3"><ViewRecordLink href={`/admin/audit/${encodeURIComponent(event.id)}`} label="audit event" /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-10 text-center text-sm text-slate-500">No audit log entries match this view.</p>}
        </section>
      ) : null}
    </AdminShell>
  );
}
