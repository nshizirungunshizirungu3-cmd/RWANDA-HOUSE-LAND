import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getPrisma } from "@/lib/prisma";
import {
  countMongoSupportThreads,
  countMongoSupportThreadsByCustomerIds,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
} from "@/lib/mongo-support";
import { AdminBarChart } from "../admin-charts";
import AdminShell from "../admin-shell";
import AdminStatCard from "../admin-stat-card";
import CustomerStatusActions from "./customer-status-actions";

type CustomerSection =
  | "overview"
  | "all"
  | "records"
  | "purchases"
  | "rentals"
  | "interactions"
  | "messages"
  | "location"
  | "audit";

type SearchParams = Promise<{
  page?: string;
  q?: string;
  customerId?: string;
  section?: string;
  status?: string;
}>;

const sections: CustomerSection[] = [
  "overview",
  "all",
  "records",
  "purchases",
  "rentals",
  "interactions",
  "messages",
  "location",
  "audit",
];
const sectionTitles: Record<CustomerSection, string> = {
  overview: "Customer Overview",
  all: "All Customers",
  records: "Customer Records",
  purchases: "Customer Purchases",
  rentals: "Customer Rentals",
  interactions: "Customer–Agent Interaction",
  messages: "Customer Messages",
  location: "Customer Location",
  audit: "Customer Audit",
};
const pageSize = 15;

function isCustomerSection(value: string): value is CustomerSection {
  return sections.some((section) => section === value);
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function formatMoney(value: { toString(): string } | number) {
  const amount = typeof value === "number" ? value : Number(value.toString());
  return `RWF ${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function locationLabel(values: Array<string | null | undefined>) {
  return values.filter(Boolean).join(" · ") || "Location not provided";
}

function PageNavigation({
  page,
  pageCount,
  href,
}: {
  page: number;
  pageCount: number;
  href: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-sm sm:px-6">
      <span className="text-slate-500">Page {page} of {pageCount}</span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50" href={href(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link className="rounded-lg bg-[#073b70] px-3 py-2 font-semibold text-white hover:bg-[#0b4d8c]" href={href(page + 1)}>
            Next
          </Link>
        ) : null}
      </div>
    </div>
  );
}

async function CustomerManagement({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const admin = await getAdminSession();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "customers.manage"))) {
    redirect("/admin");
  }

  const [
    canViewPayments,
    canViewAgents,
    canViewMessages,
    canViewAudit,
    canViewListings,
  ] = await Promise.all([
    hasAdminPermission(admin.id, "payments.manage"),
    hasAdminPermission(admin.id, "agents.manage"),
    hasAdminPermission(admin.id, "messages.manage"),
    hasAdminPermission(admin.id, "audit.view"),
    hasAdminPermission(admin.id, "listings.manage"),
  ]);
  const params = await searchParams;
  const section =
    params.section && isCustomerSection(params.section)
      ? params.section
      : "all";
  const query = params.q?.trim().slice(0, 100) ?? "";
  const customerId = [
    "purchases",
    "rentals",
    "interactions",
    "messages",
    "audit",
  ].includes(section)
    ? params.customerId?.trim().slice(0, 40) ?? ""
    : "";
  const status =
    params.status === "ACTIVE" || params.status === "INACTIVE"
      ? params.status
      : undefined;
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const prisma = getPrisma();
  const customerWhere = {
    role: "CUSTOMER" as const,
    ...(status && ["all", "records", "location"].includes(section)
      ? { isActive: status === "ACTIVE" }
      : {}),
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
  const [
    customerAccountCount,
    registeredCustomers,
    activeCustomers,
    purchasedCustomerGroups,
    rentedCustomerGroups,
    inquiryGroups,
    completedTransactionGroups,
    provinceGroups,
    newCustomerDates,
    assistedCustomerGroups,
    customers,
  ] = await Promise.all([
    prisma.marketplaceUser.count({ where: { role: "CUSTOMER" } }),
    prisma.marketplaceUser.count({
      where: { role: "CUSTOMER", passwordHash: { not: null } },
    }),
    prisma.marketplaceUser.count({
      where: { role: "CUSTOMER", isActive: true },
    }),
    canViewPayments
      ? prisma.propertyTransaction.groupBy({
          by: ["customerId"],
          where: {
            customerId: { not: null },
            transactionType: "SALE",
            status: "COMPLETED",
          },
        })
      : [],
    canViewPayments
      ? prisma.propertyTransaction.groupBy({
          by: ["customerId"],
          where: {
            customerId: { not: null },
            transactionType: "RENT",
            status: "COMPLETED",
          },
        })
      : [],
    prisma.customerInquiry.groupBy({
      by: ["customerId", "guestEmail", "guestPhone"],
      where: {
        OR: [
          { customerId: { not: null } },
          { guestEmail: { not: null } },
          { guestPhone: { not: null } },
        ],
      },
    }),
    canViewPayments
      ? prisma.propertyTransaction.groupBy({
          by: ["transactionType"],
          where: { status: "COMPLETED", customerId: { not: null } },
          _count: { _all: true },
        })
      : [],
    prisma.marketplaceUser.groupBy({
      by: ["province"],
      where: { role: "CUSTOMER" },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 8,
    }),
    prisma.marketplaceUser.findMany({
      where: {
        role: "CUSTOMER",
        createdAt: {
          gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1),
        },
      },
      select: { createdAt: true },
    }),
    prisma.customerInquiry.groupBy({
      by: ["assignedAgentId", "customerId"],
      where: {
        customerId: { not: null },
        assignedAgentId: { not: null },
      },
    }),
    ["all", "records", "location"].includes(section)
      ? prisma.marketplaceUser.findMany({
          where: customerWhere,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            publicId: true,
            name: true,
            email: true,
            phone: true,
            country: true,
            province: true,
            district: true,
            sector: true,
            cell: true,
            village: true,
            isActive: true,
            createdAt: true,
            _count: {
              select: {
                customerInquiries: true,
                transactionsAsCustomer: true,
              },
            },
          },
        })
      : [],
  ]);
  const customerThreadCounts = await countMongoSupportThreadsByCustomerIds(
    customers.map((customer) => customer.id),
  );
  const totalCustomers =
    customerAccountCount +
    inquiryGroups.filter((group) => group.customerId === null).length;
  const filteredCustomer = customerId
    ? await prisma.marketplaceUser.findFirst({
        where: { id: customerId, role: "CUSTOMER" },
        select: { name: true },
      })
    : null;
  if (customerId && !filteredCustomer) notFound();
  const locationGroups =
    section === "location"
      ? await prisma.marketplaceUser.groupBy({
          by: ["province", "district"],
          where: customerWhere,
          _count: { _all: true },
          orderBy: [{ province: "asc" }, { district: "asc" }],
        })
      : [];

  const chartAgentIds = assistedCustomerGroups
    .map((group) => group.assignedAgentId)
    .filter((id): id is string => Boolean(id));
  const chartAgents = chartAgentIds.length
    ? await prisma.agent.findMany({
        where: { id: { in: chartAgentIds } },
        select: { id: true, name: true },
      })
    : [];
  const chartAgentNames = new Map(
    chartAgents.map((agent) => [agent.id, agent.name]),
  );
  const provinceItems = provinceGroups.map((group) => ({
    label: group.province ?? "Not provided",
    value: group._count._all,
    color: "#1768ac",
  }));
  const purchaseCount =
    completedTransactionGroups.find(
      (group) => group.transactionType === "SALE",
    )?._count._all ?? 0;
  const rentalCount =
    completedTransactionGroups.find(
      (group) => group.transactionType === "RENT",
    )?._count._all ?? 0;
  const monthFormatter = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    timeZone: "Africa/Kigali",
  });
  const registrationItems = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    return {
      label: monthFormatter.format(date),
      value: newCustomerDates.filter(
        (customer) =>
          customer.createdAt.getFullYear() === date.getFullYear() &&
          customer.createdAt.getMonth() === date.getMonth(),
      ).length,
      color: "#8b5cf6",
    };
  });
  const assistedCustomerCounts = new Map<string, number>();
  for (const group of assistedCustomerGroups) {
    if (group.assignedAgentId) {
      assistedCustomerCounts.set(
        group.assignedAgentId,
        (assistedCustomerCounts.get(group.assignedAgentId) ?? 0) + 1,
      );
    }
  }
  const assistedCustomerItems = Array.from(assistedCustomerCounts.entries())
    .sort((left, right) => right[1] - left[1])
    .slice(0, 6)
    .map(([agentId, count]) => ({
      label: chartAgentNames.get(agentId) ?? "Agent",
      value: count,
      color: "#16a34a",
    }));
  const transactionWhere = {
    customerId: { not: null },
    ...(customerId ? { customerId } : {}),
    ...(section === "purchases"
      ? { transactionType: "SALE" as const }
      : section === "rentals"
        ? { transactionType: "RENT" as const }
        : {}),
    ...(query
      ? {
          OR: [
            { customer: { name: { contains: query, mode: "insensitive" as const } } },
            { listing: { title: { contains: query, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };
  const inquiryWhere = {
    AND: [
      {
        OR: [
          { customerId: { not: null } },
          { guestEmail: { not: null } },
          { guestPhone: { not: null } },
        ],
      },
      ...(customerId ? [{ customerId }] : []),
      ...(query
        ? [
            {
              OR: [
                { customer: { name: { contains: query, mode: "insensitive" as const } } },
                { customer: { email: { contains: query, mode: "insensitive" as const } } },
                { guestName: { contains: query, mode: "insensitive" as const } },
                { guestEmail: { contains: query, mode: "insensitive" as const } },
                { guestPhone: { contains: query, mode: "insensitive" as const } },
                { assignedAgent: { name: { contains: query, mode: "insensitive" as const } } },
                { listing: { title: { contains: query, mode: "insensitive" as const } } },
                { message: { contains: query, mode: "insensitive" as const } },
              ],
            },
          ]
        : []),
    ],
  };
  const matchingCustomerIds = query
    ? await prisma.marketplaceUser.findMany({
        where: {
          role: "CUSTOMER",
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        },
        select: { id: true },
        take: 10_000,
      })
    : [];
  const escapedThreadQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const threadWhere = {
    channel: { $in: ["CUSTOMER", "GUEST"] },
    ...(customerId ? { customerId } : {}),
    ...(query
      ? {
          $or: [
            { subject: { $regex: escapedThreadQuery, $options: "i" } },
            { guestName: { $regex: escapedThreadQuery, $options: "i" } },
            { guestEmail: { $regex: escapedThreadQuery, $options: "i" } },
            ...(matchingCustomerIds.length
              ? [{ customerId: { $in: matchingCustomerIds.map(({ id }) => id) } }]
              : []),
          ],
        }
      : {}),
  };
  const auditWhere = {
    resourceType: "customer",
    ...(customerId ? { resourceId: customerId } : {}),
    ...(query
      ? {
          OR: [
            { actorName: { contains: query, mode: "insensitive" as const } },
            { resourceId: { contains: query, mode: "insensitive" as const } },
            { action: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [
    transactions,
    inquiries,
    threadDocuments,
    auditEvents,
  ] = await Promise.all([
    (section === "purchases" || section === "rentals") && canViewPayments
      ? prisma.propertyTransaction.findMany({
          where: transactionWhere,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            transactionType: true,
            amount: true,
            status: true,
            createdAt: true,
            completedAt: true,
            customer: { select: { id: true, name: true } },
            listing: { select: { id: true, title: true } },
          },
        })
      : [],
    section === "interactions" && canViewAgents
      ? prisma.customerInquiry.findMany({
          where: inquiryWhere,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            message: true,
            status: true,
            createdAt: true,
            guestName: true,
            guestEmail: true,
            customer: { select: { id: true, name: true, email: true, phone: true } },
            assignedAgent: { select: { id: true, name: true } },
            listing: { select: { id: true, title: true } },
          },
        })
      : [],
    section === "messages" && canViewMessages
      ? findMongoSupportThreads(threadWhere, {
          skip: (page - 1) * pageSize,
          limit: pageSize,
        })
      : [],
    section === "audit" && canViewAudit
      ? prisma.adminAuditEvent.findMany({
          where: auditWhere,
          orderBy: { createdAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            action: true,
            actorName: true,
            resourceId: true,
            details: true,
            ipAddress: true,
            userAgent: true,
            createdAt: true,
          },
        })
      : [],
  ]);
  const threadSummaries = await getMongoSupportThreadSummaries(
    threadDocuments.map((thread) => thread.id),
  );
  const threadCustomerIds = Array.from(
    new Set(
      threadDocuments
        .map((thread) => thread.customerId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const threadCustomers = threadCustomerIds.length
    ? await prisma.marketplaceUser.findMany({
        where: { id: { in: threadCustomerIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const threadCustomersById = new Map(
    threadCustomers.map((customer) => [customer.id, customer]),
  );
  const threads = threadDocuments.map((thread) => {
    const summary = threadSummaries.get(thread.id);
    return {
      ...thread,
      customer: thread.customerId
        ? threadCustomersById.get(thread.customerId) ?? null
        : null,
      messages: summary
        ? [{ body: summary.latestMessage, createdAt: summary.latestCreatedAt }]
        : [],
      _count: { messages: summary?.messageCount ?? 0 },
    };
  });
  const customerCount = ["all", "records", "location"].includes(section)
    ? await prisma.marketplaceUser.count({ where: customerWhere })
    : 0;
  const sectionRecordCount =
    section === "purchases" || section === "rentals"
      ? canViewPayments
        ? await prisma.propertyTransaction.count({ where: transactionWhere })
        : 0
      : section === "interactions"
        ? canViewAgents
          ? await prisma.customerInquiry.count({ where: inquiryWhere })
          : 0
        : section === "messages"
          ? canViewMessages
            ? await countMongoSupportThreads(threadWhere)
            : 0
          : section === "audit"
            ? canViewAudit
              ? await prisma.adminAuditEvent.count({ where: auditWhere })
              : 0
            : customerCount;
  const pageCount = Math.max(1, Math.ceil(sectionRecordCount / pageSize));
  const currentPage = Math.min(page, pageCount);
  const sectionNotice =
    (section === "purchases" || section === "rentals") && !canViewPayments
      ? "You do not have permission to view customer transactions."
      : section === "interactions" && !canViewAgents
        ? "You do not have permission to view customer–agent interactions."
        : section === "messages" && !canViewMessages
          ? "You do not have permission to view customer messages."
          : section === "audit" && !canViewAudit
            ? "You do not have permission to view customer audit history."
            : null;

  function pageHref(nextPage: number) {
    const search = new URLSearchParams();
    if (section !== "all") search.set("section", section);
    if (query) search.set("q", query);
    if (customerId) search.set("customerId", customerId);
    if (status) search.set("status", status);
    search.set("page", String(nextPage));
    return `/admin/customers?${search.toString()}`;
  }

  return (
    <AdminShell
      active="customers"
      currentSubsection={section}
      adminName={admin.name}
      breadcrumb="ILS Admin / Customers"
      title="Customer Management"
    >
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">{sectionTitles[section]}</h2>
        {filteredCustomer ? (
          <p className="mt-2 text-sm text-slate-600">
            Showing records for <span className="font-semibold">{filteredCustomer.name}</span>
            {" · "}
            <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/customers?section=${section}`}>
              Clear customer filter
            </Link>
          </p>
        ) : null}
        {sectionNotice ? (
          <p aria-live="polite" className="mt-2 text-sm text-amber-800" role="status">
            {sectionNotice}
          </p>
        ) : null}
      </div>

      {section === "overview" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AdminStatCard icon="users" label="Total customers" tone="blue" value={totalCustomers} />
            <AdminStatCard icon="users" label="Registered customers" tone="violet" value={registeredCustomers} />
            <AdminStatCard icon="check" label="Active customers" tone="green" value={activeCustomers} />
            {canViewPayments ? (
              <>
                <AdminStatCard icon="home" label="Customers who purchased" tone="blue" value={purchasedCustomerGroups.length} />
                <AdminStatCard icon="home" label="Customers who rented" tone="green" value={rentedCustomerGroups.length} />
              </>
            ) : null}
            <AdminStatCard icon="users" label="Customers who contacted ILS" tone="yellow" value={inquiryGroups.length} />
          </div>
          <section className="mt-6 grid gap-5 lg:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">Customers per province</h3>
              <div className="mt-5">
                <AdminBarChart items={provinceItems.length ? provinceItems : [{ label: "No recorded locations", value: 0, color: "#1768ac" }]} />
              </div>
            </article>
            {canViewPayments ? (
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h3 className="text-base font-bold text-slate-900">Purchases vs rentals</h3>
                <div className="mt-5">
                  <AdminBarChart
                    items={[
                      { label: "Purchases", value: purchaseCount, color: "#1768ac" },
                      { label: "Rentals", value: rentalCount, color: "#16a34a" },
                    ]}
                  />
                </div>
              </article>
            ) : null}
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="text-base font-bold text-slate-900">New registrations per month</h3>
              <div className="mt-5"><AdminBarChart items={registrationItems} /></div>
            </article>
            {canViewAgents ? (
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h3 className="text-base font-bold text-slate-900">Customers assisted by agents</h3>
                <div className="mt-5">
                  <AdminBarChart items={assistedCustomerItems.length ? assistedCustomerItems : [{ label: "No agent-assisted customers", value: 0, color: "#16a34a" }]} />
                </div>
              </article>
            ) : null}
          </section>
        </>
      ) : null}

      {["all", "records", "location"].includes(section) ? (
        <form action="/admin/customers" className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm" method="get">
          {section !== "all" ? <input name="section" type="hidden" value={section} /> : null}
          <label className="sr-only" htmlFor="customer-search">Search customers</label>
          <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 sm:max-w-sm" defaultValue={query} id="customer-search" maxLength={100} name="q" placeholder="Search name, email, phone or location" type="search" />
          <label className="sr-only" htmlFor="customer-status">Filter by status</label>
          <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700" defaultValue={status ?? "ALL"} id="customer-status" name="status">
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c]" type="submit">Search</button>
        </form>
      ) : null}

      {["all", "records", "location"].includes(section) && !sectionNotice ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
            <h3 className="text-base font-bold text-slate-900">
              {section === "location" ? "Customers by location" : "Customer records"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">{sectionRecordCount.toLocaleString()} customer records</p>
          </div>
          {customers.length ? (
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[1050px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 sm:px-6">Customer</th>
                    <th className="px-4 py-3.5">Phone</th>
                    <th className="px-4 py-3.5">Email</th>
                    <th className="px-4 py-3.5">Location</th>
                    <th className="px-4 py-3.5">Registered</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 sm:px-6">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((customer) => (
                    <tr className="align-top hover:bg-blue-50/40" key={customer.id}>
                      <td className="px-5 py-4 sm:px-6">
                        <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/customers/${customer.id}`}>{customer.name}</Link>
                        <span className="mt-1 block text-[11px] text-slate-400">ID: {customer.publicId}</span>
                        {section === "records" ? (
                          <span className="mt-1 block text-xs text-slate-500">
                            {customer._count.transactionsAsCustomer} transactions · {customer._count.customerInquiries} inquiries · {customerThreadCounts.get(customer.id) ?? 0} messages
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">{customer.phone ?? "—"}</td>
                      <td className="px-4 py-4 text-sm text-slate-700">{customer.email ?? "—"}</td>
                      <td className="max-w-[240px] px-4 py-4 text-sm text-slate-600">
                        {locationLabel([customer.village, customer.cell, customer.sector, customer.district, customer.province, customer.country])}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-slate-500">{formatDate(customer.createdAt)}</td>
                      <td className="px-4 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${customer.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                          {customer.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="min-w-[220px] px-5 py-4 sm:px-6">
                        <Link className="inline-block rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#1768ac] hover:bg-blue-50" href={`/admin/customers/${customer.id}`}>View record</Link>
                        <CustomerStatusActions customerId={customer.id} isActive={customer.isActive} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 py-12 text-center text-sm text-slate-500">No customer records match this search.</p>}
          <PageNavigation href={pageHref} page={currentPage} pageCount={pageCount} />
        </section>
      ) : null}

      {section === "location" ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
            <h3 className="text-base font-bold text-slate-900">Customers by province and district</h3>
            <p className="mt-1 text-sm text-slate-500">Grouped from the customer-provided profile locations.</p>
          </div>
          {locationGroups.length ? (
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[560px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 sm:px-6">Province</th>
                    <th className="px-4 py-3.5">District</th>
                    <th className="px-5 py-3.5 text-right sm:px-6">Customers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {locationGroups.map((group) => (
                    <tr className="hover:bg-blue-50/40" key={`${group.province ?? ""}:${group.district ?? ""}`}>
                      <td className="px-5 py-3.5 text-sm font-semibold text-slate-800 sm:px-6">{group.province ?? "Not provided"}</td>
                      <td className="px-4 py-3.5 text-sm text-slate-700">{group.district ?? "Not provided"}</td>
                      <td className="px-5 py-3.5 text-right text-sm font-semibold text-slate-800 sm:px-6">{group._count._all.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No customer locations match this view.</p>
          )}
        </section>
      ) : null}

      {(section === "purchases" || section === "rentals") && !sectionNotice ? (
        <>
          <form action="/admin/customers" className="mt-5 flex gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm" method="get">
            <input name="section" type="hidden" value={section} />
            {customerId ? <input name="customerId" type="hidden" value={customerId} /> : null}
            <label className="sr-only" htmlFor="transaction-search">Search transactions</label>
            <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" defaultValue={query} id="transaction-search" maxLength={100} name="q" placeholder="Search customer or listing" type="search" />
            <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white" type="submit">Search</button>
          </form>
          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[850px] text-left">
                <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                  <tr><th className="px-5 py-3.5 sm:px-6">Customer / Listing</th><th className="px-4 py-3.5">Type</th><th className="px-4 py-3.5">Amount</th><th className="px-4 py-3.5">Status</th><th className="px-5 py-3.5 sm:px-6">Date</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((transaction) => (
                    <tr className="hover:bg-blue-50/40" key={transaction.id}>
                      <td className="px-5 py-4 sm:px-6">
                        {transaction.customer ? <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/customers/${transaction.customer.id}`}>{transaction.customer.name}</Link> : "Guest customer"}
                        {canViewListings ? (
                          <Link className="mt-1 block text-xs text-slate-500 hover:text-[#1768ac]" href={`/admin/listings/${transaction.listing.id}`}>{transaction.listing.title}</Link>
                        ) : (
                          <span className="mt-1 block text-xs text-slate-500">{transaction.listing.title}</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-700">{humanize(transaction.transactionType)}</td>
                      <td className="px-4 py-4 text-sm font-semibold text-slate-800">{formatMoney(transaction.amount)}</td>
                      <td className="px-4 py-4 text-sm text-slate-700">{humanize(transaction.status)}</td>
                      <td className="px-5 py-4 text-sm text-slate-500 sm:px-6">{transaction.completedAt ? formatDate(transaction.completedAt) : formatDate(transaction.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!transactions.length ? <p className="px-5 py-12 text-center text-sm text-slate-500">No customer transactions match this view.</p> : null}
            <PageNavigation href={pageHref} page={currentPage} pageCount={pageCount} />
          </section>
        </>
      ) : null}

      {section === "interactions" && !sectionNotice ? (
        <>
          <form action="/admin/customers" className="mt-5 flex gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm" method="get">
            <input name="section" type="hidden" value={section} />
            {customerId ? <input name="customerId" type="hidden" value={customerId} /> : null}
            <label className="sr-only" htmlFor="interaction-search">Search interactions</label>
            <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" defaultValue={query} id="interaction-search" maxLength={100} name="q" placeholder="Search customer, agent or listing" type="search" />
            <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white" type="submit">Search</button>
          </form>
          <section className="mt-6 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {inquiries.map((inquiry) => (
              <article className="px-5 py-4 sm:px-6" key={inquiry.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {inquiry.customer ? <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/customers/${inquiry.customer.id}`}>{inquiry.customer.name}</Link> : <span className="font-semibold text-slate-800">{inquiry.guestName ?? "Guest customer"}</span>}
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{humanize(inquiry.status)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{inquiry.customer?.email ?? inquiry.guestEmail ?? "No email"} · {inquiry.customer?.phone ?? "No phone"} · {formatDate(inquiry.createdAt)}</p>
                <p className="mt-2 text-sm leading-6 text-slate-700">{inquiry.message}</p>
                <p className="mt-2 text-xs text-slate-500">
                  Agent: {inquiry.assignedAgent && canViewAgents ? <Link className="text-[#1768ac] hover:underline" href={`/admin/agents/${inquiry.assignedAgent.id}`}>{inquiry.assignedAgent.name}</Link> : inquiry.assignedAgent?.name ?? "Not assigned"}
                  {" · "}
                  Listing: {inquiry.listing && canViewListings ? <Link className="text-[#1768ac] hover:underline" href={`/admin/listings/${inquiry.listing.id}`}>{inquiry.listing.title}</Link> : inquiry.listing?.title ?? "General inquiry"}
                </p>
              </article>
            ))}
            {!inquiries.length ? <p className="px-5 py-12 text-center text-sm text-slate-500">No customer–agent interactions recorded.</p> : null}
            <PageNavigation href={pageHref} page={currentPage} pageCount={pageCount} />
          </section>
        </>
      ) : null}

      {section === "messages" && !sectionNotice ? (
        <>
          <form action="/admin/customers" className="mt-5 flex gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm" method="get">
            <input name="section" type="hidden" value="messages" />
            {customerId ? <input name="customerId" type="hidden" value={customerId} /> : null}
            <label className="sr-only" htmlFor="customer-message-search">Search customer messages</label>
            <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" defaultValue={query} id="customer-message-search" maxLength={100} name="q" placeholder="Search subject, customer or email" type="search" />
            <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white" type="submit">Search</button>
          </form>
          <section className="mt-6 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {threads.map((thread) => (
              <article className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 sm:px-6" key={thread.id}>
                <div className="min-w-0 flex-1">
                  <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/messages/${thread.id}`}>{thread.subject}</Link>
                  <p className="mt-1 text-xs text-slate-500">
                    {thread.customer ? <Link className="text-[#1768ac] hover:underline" href={`/admin/customers/${thread.customer.id}`}>{thread.customer.name}</Link> : thread.guestName ?? "Guest"}
                    {" · "}{thread.customer?.email ?? thread.guestEmail ?? "No email"}
                    {" · "}{humanize(thread.status)} · {thread._count.messages} messages · {formatDate(thread.updatedAt)}
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-700">{thread.messages[0]?.body ?? "No messages yet."}</p>
                </div>
                <Link className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1768ac] hover:bg-blue-50" href={`/admin/messages/${thread.id}`}>Open conversation</Link>
              </article>
            ))}
            {!threads.length ? <p className="px-5 py-12 text-center text-sm text-slate-500">No customer conversations recorded.</p> : null}
            <PageNavigation href={pageHref} page={currentPage} pageCount={pageCount} />
          </section>
        </>
      ) : null}

      {section === "audit" && !sectionNotice ? (
        <>
          <form action="/admin/customers" className="mt-5 flex gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm" method="get">
            <input name="section" type="hidden" value="audit" />
            {customerId ? <input name="customerId" type="hidden" value={customerId} /> : null}
            <label className="sr-only" htmlFor="customer-audit-search">Search audit events</label>
            <input className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" defaultValue={query} id="customer-audit-search" maxLength={100} name="q" placeholder="Search activity or customer" type="search" />
            <button className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white" type="submit">Search</button>
          </form>
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs text-slate-500">Customer registration, sign-in, inquiry and status events. IP and customer-provided profile location are shown where recorded; device geolocation is not collected.</p>
            {auditEvents.length ? (
              <ol className="mt-4 divide-y divide-slate-100">
                {auditEvents.map((event) => (
                  <li className="py-3 first:pt-0 last:pb-0" key={event.id}>
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-800">{humanize(event.action)}</span>
                      <time className="text-xs text-slate-500">{formatDate(event.createdAt)}</time>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{event.actorName ?? "System"} · Customer {event.resourceId ?? "—"}{event.ipAddress ? ` · IP ${event.ipAddress}` : ""}</p>
                    {event.details ? <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{JSON.stringify(event.details)}</pre> : null}
                    {event.userAgent ? <p className="mt-1 break-all text-xs text-slate-400">{event.userAgent}</p> : null}
                  </li>
                ))}
              </ol>
            ) : <p className="mt-4 text-sm text-slate-500">No customer audit events recorded.</p>}
            <PageNavigation href={pageHref} page={currentPage} pageCount={pageCount} />
          </section>
        </>
      ) : null}
    </AdminShell>
  );
}

export default function CustomersPage(props: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading customer management…
        </main>
      }
    >
      <CustomerManagement searchParams={props.searchParams} />
    </Suspense>
  );
}
