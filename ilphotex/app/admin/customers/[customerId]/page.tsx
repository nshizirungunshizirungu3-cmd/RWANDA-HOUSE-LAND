import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getPrisma } from "@/lib/prisma";
import {
  countMongoSupportThreads,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
} from "@/lib/mongo-support";
import AdminShell from "../../admin-shell";
import AdminRecordHeader from "../../admin-record-header";
import RecordPdfActions from "../../record-pdf-actions";
import CustomerStatusActions from "../customer-status-actions";

type Props = { params: Promise<{ customerId: string }> };

function formatDate(value: Date | null) {
  if (!value) return "Not completed";
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(value);
}

function formatMoney(value: { toString(): string }) {
  const amount = Number(value.toString());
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

export default async function CustomerRecordPage({ params }: Props) {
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
    canViewKyc,
    canViewListings,
  ] = await Promise.all([
    hasAdminPermission(admin.id, "payments.manage"),
    hasAdminPermission(admin.id, "agents.manage"),
    hasAdminPermission(admin.id, "messages.manage"),
    hasAdminPermission(admin.id, "audit.view"),
    hasAdminPermission(admin.id, "kyc.review"),
    hasAdminPermission(admin.id, "listings.manage"),
  ]);
  const { customerId } = await params;
  const prisma = getPrisma();
  const customer = await prisma.marketplaceUser.findFirst({
    where: { id: customerId, role: "CUSTOMER" },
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
      updatedAt: true,
      _count: {
        select: {
          customerInquiries: true,
          transactionsAsCustomer: true,
        },
      },
    },
  });
  if (!customer) notFound();

  const [transactions, inquiries, threadCount, threadDocuments, auditEvents, kycRecords] =
    await Promise.all([
      canViewPayments
        ? prisma.propertyTransaction.findMany({
            where: { customerId: customer.id },
            orderBy: { createdAt: "desc" },
            take: 20,
            select: {
              id: true,
              transactionType: true,
              amount: true,
              status: true,
              createdAt: true,
              completedAt: true,
              listing: { select: { id: true, title: true } },
            },
          })
        : [],
      canViewAgents
        ? prisma.customerInquiry.findMany({
            where: { customerId: customer.id },
            orderBy: { createdAt: "desc" },
            take: 20,
            select: {
              id: true,
              message: true,
              status: true,
              createdAt: true,
              assignedAgent: { select: { id: true, name: true } },
              listing: { select: { id: true, title: true } },
            },
          })
        : [],
      canViewMessages
        ? countMongoSupportThreads({ customerId: customer.id })
        : 0,
      canViewMessages
        ? findMongoSupportThreads({ customerId: customer.id }, { limit: 20 })
        : [],
      canViewAudit
        ? prisma.adminAuditEvent.findMany({
            where: { resourceType: "customer", resourceId: customer.id },
            orderBy: { createdAt: "desc" },
            take: 25,
            select: {
              id: true,
              action: true,
              actorName: true,
              details: true,
              ipAddress: true,
              userAgent: true,
              createdAt: true,
            },
          })
        : [],
      canViewKyc
        ? prisma.kycRecord.findMany({
            where: { marketplaceUserId: customer.id },
            orderBy: { submittedAt: "desc" },
            select: {
              id: true,
              status: true,
              documentType: true,
              submittedAt: true,
              reviewedAt: true,
            },
          })
        : [],
    ]);
  const threadSummaries = await getMongoSupportThreadSummaries(
    threadDocuments.map((thread) => thread.id),
  );
  const threads = threadDocuments.map((thread) => {
    const summary = threadSummaries.get(thread.id);
    return {
        ...thread,
        messages: summary
          ? [{ body: summary.latestMessage, createdAt: summary.latestCreatedAt }]
          : [],
        _count: { messages: summary?.messageCount ?? 0 },
    };
  });

  const pdfFields = [
    { label: "Customer ID", value: customer.publicId },
    { label: "Full name", value: customer.name },
    { label: "Email", value: customer.email ?? "Not provided" },
    { label: "Phone", value: customer.phone ?? "Not provided" },
    {
      label: "Location",
      value:
        [customer.village, customer.cell, customer.sector, customer.district, customer.province, customer.country]
          .filter(Boolean)
          .join(" / ") || "Not provided",
    },
    { label: "Account status", value: customer.isActive ? "Active" : "Inactive" },
    { label: "Registered", value: formatDate(customer.createdAt) },
    {
      label: "Purchases and rentals",
      value: canViewPayments
        ? (transactions
            .map(
              (transaction) =>
                `${transaction.transactionType} · ${transaction.listing.title} · ${formatMoney(transaction.amount)} · ${transaction.status}`,
            )
            .join("\n") || "No transactions")
        : "Restricted",
    },
    {
      label: "Agent interactions",
      value: canViewAgents
        ? (inquiries
            .map(
              (inquiry) =>
                `${inquiry.createdAt.toISOString()} · ${inquiry.status} · ${inquiry.assignedAgent?.name ?? "No agent"} · ${inquiry.message}`,
            )
            .join("\n") || "No interactions")
        : "Restricted",
    },
    {
      label: "Messages",
      value: canViewMessages
        ? (threads
            .map(
              (thread) =>
                `${thread.subject} · ${thread.status} · ${thread.messages[0]?.body ?? "No messages"}`,
            )
            .join("\n") || "No conversations")
        : "Restricted",
    },
  ];

  return (
    <AdminShell
      active="customers"
      currentSubsection="records"
      adminName={admin.name}
      breadcrumb="ILS Admin / Customers"
      title="Customer Record"
    >
      <div className="mx-auto max-w-5xl">
        <Link className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50" href="/admin/customers">
          Back to customers
        </Link>
        <AdminRecordHeader
          recordId={customer.publicId}
          recordType="Customer"
          status={customer.isActive ? "Active" : "Inactive"}
          statusClass={customer.isActive ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}
          title={customer.name}
        />
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">Customer profile</h2>
            <CustomerStatusActions customerId={customer.id} isActive={customer.isActive} />
          </div>
          <dl className="mt-5 grid gap-5 sm:grid-cols-2">
            {[
              ["Customer ID", customer.publicId],
              ["Email", customer.email ?? "Not provided"],
              ["Phone", customer.phone ?? "Not provided"],
              ["Country", customer.country ?? "Not provided"],
              ["Province", customer.province ?? "Not provided"],
              ["District", customer.district ?? "Not provided"],
              ["Sector / Cell / Village", [customer.sector, customer.cell, customer.village].filter(Boolean).join(" / ") || "Not provided"],
              ["Registered", formatDate(customer.createdAt)],
              ["Updated", formatDate(customer.updatedAt)],
              ["Purchases and rentals", canViewPayments ? customer._count.transactionsAsCustomer.toLocaleString() : "Restricted"],
              ["Inquiries", canViewAgents ? customer._count.customerInquiries.toLocaleString() : "Restricted"],
              ["Conversations", canViewMessages ? threadCount.toLocaleString() : "Restricted"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-slate-500">{label}</dt>
                <dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {canViewPayments ? (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Purchases and rentals</h2>
            {transactions.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {transactions.map((transaction) => (
                  <li className="flex flex-wrap justify-between gap-3 py-3" key={transaction.id}>
                    <div>
                      {canViewListings ? (
                        <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/listings/${transaction.listing.id}`}>
                          {transaction.listing.title}
                        </Link>
                      ) : (
                        <span className="font-semibold text-slate-800">{transaction.listing.title}</span>
                      )}
                      <p className="mt-1 text-xs text-slate-500">
                        {humanize(transaction.transactionType)} · {humanize(transaction.status)} · {formatDate(transaction.completedAt ?? transaction.createdAt)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-slate-800">{formatMoney(transaction.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-slate-500">No purchases or rentals recorded.</p>}
            <div className="mt-3 flex flex-wrap gap-4">
              <Link className="text-xs font-semibold text-[#1768ac] hover:underline" href={`/admin/customers?section=purchases&customerId=${encodeURIComponent(customer.id)}`}>
                View all customer purchases
              </Link>
              <Link className="text-xs font-semibold text-[#1768ac] hover:underline" href={`/admin/customers?section=rentals&customerId=${encodeURIComponent(customer.id)}`}>
                View all customer rentals
              </Link>
            </div>
          </section>
        ) : null}

        {canViewAgents ? (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Customer–agent interactions</h2>
            {inquiries.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {inquiries.map((inquiry) => (
                  <li className="py-3" key={inquiry.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {canViewListings && inquiry.listing ? (
                        <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/listings/${inquiry.listing.id}`}>
                          {inquiry.listing.title}
                        </Link>
                      ) : (
                        <span className="text-sm font-semibold text-slate-800">{inquiry.listing?.title ?? "General inquiry"}</span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{humanize(inquiry.status)}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Agent: {inquiry.assignedAgent
                        ? <Link className="text-[#1768ac] hover:underline" href={`/admin/agents/${inquiry.assignedAgent.id}`}>{inquiry.assignedAgent.name}</Link>
                        : "Not assigned"} · {formatDate(inquiry.createdAt)}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{inquiry.message}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-slate-500">No agent interactions recorded.</p>}
            <Link className="mt-3 inline-block text-xs font-semibold text-[#1768ac] hover:underline" href={`/admin/customers?section=interactions&customerId=${encodeURIComponent(customer.id)}`}>
              View all interactions
            </Link>
          </section>
        ) : null}

        {canViewMessages ? (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Messages with ILS</h2>
            {threads.length ? (
              <ul className="mt-4 divide-y divide-slate-100">
                {threads.map((thread) => (
                  <li className="py-3" key={thread.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/messages/${thread.id}`}>{thread.subject}</Link>
                      <span className="text-xs text-slate-500">{humanize(thread.status)} · {thread._count.messages} messages</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Updated {formatDate(thread.updatedAt)}</p>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-700">{thread.messages[0]?.body ?? "No messages yet."}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-slate-500">No conversations recorded.</p>}
            <Link className="mt-3 inline-block text-xs font-semibold text-[#1768ac] hover:underline" href={`/admin/customers?section=messages&customerId=${encodeURIComponent(customer.id)}`}>
              View customer messages
            </Link>
          </section>
        ) : null}

        {canViewKyc ? (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Identity verification</h2>
            {kycRecords.length ? (
              <ul className="mt-3 divide-y divide-slate-100">
                {kycRecords.map((record) => (
                  <li className="flex flex-wrap justify-between gap-2 py-3" key={record.id}>
                    <Link className="font-semibold text-[#1768ac] hover:underline" href={`/admin/kyc/${record.id}`}>
                      {humanize(record.status)} · {record.documentType ?? "Document type not recorded"}
                    </Link>
                    <span className="text-xs text-slate-500">Submitted {formatDate(record.submittedAt)} · Reviewed {formatDate(record.reviewedAt)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-slate-500">No KYC record submitted.</p>}
          </section>
        ) : null}

        {canViewAudit ? (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Customer audit history</h2>
            <p className="mt-1 text-xs text-slate-500">IP and customer-provided location are shown where recorded; device geolocation is not collected.</p>
            {auditEvents.length ? (
              <ol className="mt-4 divide-y divide-slate-100">
                {auditEvents.map((event) => (
                  <li className="py-3" key={event.id}>
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-800">{humanize(event.action)}</span>
                      <time className="text-xs text-slate-500">{formatDate(event.createdAt)}</time>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{event.actorName ?? "System"}{event.ipAddress ? ` · IP ${event.ipAddress}` : ""}</p>
                    {event.details ? <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{JSON.stringify(event.details)}</pre> : null}
                    {event.userAgent ? <p className="mt-1 break-all text-xs text-slate-400">{event.userAgent}</p> : null}
                  </li>
                ))}
              </ol>
            ) : <p className="mt-3 text-sm text-slate-500">No audit events recorded.</p>}
            <Link className="mt-3 inline-block text-xs font-semibold text-[#1768ac] hover:underline" href={`/admin/customers?section=audit&customerId=${encodeURIComponent(customer.id)}`}>
              View full audit history
            </Link>
          </section>
        ) : null}

        <RecordPdfActions
          fields={pdfFields}
          publicPath={`/admin/customers/${encodeURIComponent(customer.id)}`}
          recordId={customer.publicId}
          recordType="Customer"
          title={customer.name}
        />
      </div>
    </AdminShell>
  );
}
