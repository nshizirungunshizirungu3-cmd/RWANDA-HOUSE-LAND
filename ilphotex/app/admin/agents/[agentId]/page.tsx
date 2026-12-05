import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission, isSuperAdmin } from "@/lib/admin-permissions";
import { getPrisma } from "@/lib/prisma";
import { findMongoSupportThreads, getMongoSupportThreadSummaries } from "@/lib/mongo-support";
import AdminShell from "../../admin-shell";
import AdminRecordHeader from "../../admin-record-header";
import RecordPdfActions from "../../record-pdf-actions";
import ViewRecordLink from "../../view-record-link";
import AgentStatusActions from "../agent-status-actions";
import ProfileChangeActions from "../profile-change-actions";

type Props = { params: Promise<{ agentId: string }> };
type AgentStatus =
  | "PENDING"
  | "SHORTLISTED"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";
type ListingStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED"
  | "SOLD"
  | "RENTED"
  | "EXPIRED";

const statusLabels: Record<AgentStatus, string> = {
  PENDING: "Waiting for review",
  SHORTLISTED: "Shortlisted",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  SUSPENDED: "Suspended",
};
const listingStatusLabels: Record<ListingStatus, string> = {
  PENDING: "Pending approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
  SOLD: "Sold",
  RENTED: "Rented",
  EXPIRED: "Expired",
};
const statusColors: Record<AgentStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  SHORTLISTED: "bg-sky-50 text-sky-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-violet-50 text-violet-700",
};
const profileChangeLabels: Record<string, string> = {
  email: "Email",
  country: "Country",
  province: "Province",
  district: "District",
  sector: "Sector",
  cell: "Cell",
  village: "Village",
  referralSource: "Registration source",
  latitude: "Latitude",
  longitude: "Longitude",
};

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(value);
}

async function AgentDetails({ params }: Props) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!(await hasAdminPermission(admin.id, "agents.manage"))) {
    redirect("/admin");
  }
  const [
    canViewAudit,
    canViewKyc,
    canViewCustomers,
    canViewPayments,
    canViewMessages,
    canManageSellers,
    canViewListings,
    canReviewProfileChanges,
  ] =
    await Promise.all([
      hasAdminPermission(admin.id, "audit.view"),
      hasAdminPermission(admin.id, "kyc.review"),
      hasAdminPermission(admin.id, "customers.manage"),
      hasAdminPermission(admin.id, "payments.manage"),
      hasAdminPermission(admin.id, "messages.manage"),
      hasAdminPermission(admin.id, "sellers.manage"),
      hasAdminPermission(admin.id, "listings.manage"),
      isSuperAdmin(admin.id),
    ]);

  const { agentId } = await params;
  const prisma = getPrisma();
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: {
      _count: {
        select: {
          assignments: true,
          listings: true,
          customerInquiries: true,
          transactionsAsAgent: true,
        },
      },
    },
  });
  if (!agent) {
    notFound();
  }
  const [
    statusHistory,
    activityEvents,
    assignments,
    agentListings,
    kycRecords,
    customerInquiries,
    transactions,
    commissions,
    supportThreads,
    profileChangeRequests,
  ] = await Promise.all([
    canViewAudit
      ? prisma.agentStatusHistory.findMany({
          where: { agentId: agent.id },
          orderBy: { createdAt: "desc" },
          include: { admin: { select: { name: true } } },
        })
      : [],
    canViewAudit
      ? prisma.adminAuditEvent.findMany({
          where: { resourceType: "agent", resourceId: agent.id },
          orderBy: { createdAt: "desc" },
          take: 20,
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
    canManageSellers
        ? prisma.sellerAgentAssignment.findMany({
            where: { agentId: agent.id },
            orderBy: { assignedAt: "desc" },
            include: {
              seller: { select: { id: true, name: true, email: true, phone: true } },
              assignedByAdmin: { select: { name: true } },
            },
          })
        : [],
    canViewListings
        ? prisma.listing.findMany({
            where: { assignedAgentId: agent.id },
            orderBy: { createdAt: "desc" },
            take: 10,
            include: { seller: { select: { id: true, name: true } } },
          })
        : [],
    canViewKyc
      ? prisma.kycRecord.findMany({
          where: { agentId: agent.id },
          orderBy: { submittedAt: "desc" },
          select: {
            id: true,
            publicId: true,
            status: true,
            legalName: true,
            documentType: true,
            documentNumber: true,
            country: true,
            reviewerNotes: true,
            submittedAt: true,
            reviewedAt: true,
          },
        })
      : [],
    canViewCustomers
      ? prisma.customerInquiry.findMany({
          where: { assignedAgentId: agent.id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            guestName: true,
            guestEmail: true,
            guestPhone: true,
            status: true,
            message: true,
            createdAt: true,
            customer: { select: { id: true, name: true, email: true, phone: true } },
            listing: { select: { id: true, title: true } },
          },
        })
      : [],
    canViewPayments
      ? prisma.propertyTransaction.findMany({
          where: { agentId: agent.id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            transactionType: true,
            amount: true,
            status: true,
            completedAt: true,
            createdAt: true,
            listing: { select: { id: true, title: true } },
            customer: { select: { id: true, name: true } },
            commission: {
              select: { amount: true, rate: true, basis: true, status: true },
            },
          },
        })
      : [],
    canViewPayments
      ? prisma.agentCommission.findMany({
          where: { agentId: agent.id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            amount: true,
            rate: true,
            basis: true,
            status: true,
            paidAt: true,
            paymentNote: true,
            createdAt: true,
            transaction: {
              select: {
                id: true,
                transactionType: true,
                listing: { select: { id: true, title: true } },
              },
            },
          },
        })
      : [],
    canViewMessages
      ? findMongoSupportThreads({ agentId: agent.id }, { limit: 10 })
      : [],
    prisma.agentProfileChangeRequest.findMany({
      where: { agentId: agent.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        publicId: true,
        status: true,
        reason: true,
        reviewNote: true,
        createdAt: true,
        reviewedAt: true,
        requestedChanges: true,
      },
    }),
  ]);
  const supportThreadSummaries = await getMongoSupportThreadSummaries(
    supportThreads.map((thread) => thread.id),
  );
  const supportThreadsWithCounts = supportThreads.map((thread) => ({
    ...thread,
    _count: {
      messages: supportThreadSummaries.get(thread.id)?.messageCount ?? 0,
    },
  }));
  const profileChangeRequestSummaries = profileChangeRequests.map((item) => {
    const requestedChanges =
      typeof item.requestedChanges === "object" &&
      item.requestedChanges !== null &&
      !Array.isArray(item.requestedChanges)
        ? item.requestedChanges
        : {};
    return {
      id: item.id,
      publicId: item.publicId,
      status: item.status,
      reason: item.reason,
      reviewNote: item.reviewNote,
      createdAt: item.createdAt.toISOString(),
      reviewedAt: item.reviewedAt?.toISOString() ?? null,
      changes: Object.entries(requestedChanges)
        .filter(([key]) => Object.prototype.hasOwnProperty.call(profileChangeLabels, key))
        .map(([key, value]) => ({
          key,
          label: profileChangeLabels[key],
          value:
            typeof value === "string" || typeof value === "number"
              ? String(value)
              : "",
        })),
    };
  });

  const activeAssignments = assignments.filter(
    (assignment) => assignment.status === "ACTIVE",
  );

  return (
    <AdminShell
      active="agents"
      currentSubsection="all-info"
      adminName={admin.name}
      breadcrumb="ILS Admin / Agents"
      title="Agent Record"
    >
      <div className="mx-auto max-w-5xl py-1">
        <Link
          className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href="/admin/agents"
        >
          Back to agents
        </Link>
        <AdminRecordHeader
          recordId={agent.publicId}
          recordType="Agent"
          status={statusLabels[agent.status]}
          statusClass={statusColors[agent.status]}
          title={agent.name}
        />

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <ProfileChangeActions
              agentId={agent.id}
              canReview={canReviewProfileChanges}
              requests={profileChangeRequestSummaries}
            />
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Agent profile
              </h2>
              <dl className="mt-5 grid gap-5 sm:grid-cols-2">
                {[
                  ["Full name", agent.name],
                  ["Email", agent.email ?? "Not provided"],
                  ["Phone", agent.phone ?? "Not provided"],
                  ["Registered", formatDate(agent.createdAt)],
                  ["Country", agent.country ?? "Not provided"],
                  ["Province", agent.province ?? "Not provided"],
                  ["District", agent.district ?? "Not provided"],
                  ["Sector / Cell / Village", [agent.sector, agent.cell, agent.village].filter(Boolean).join(" / ") || "Not provided"],
                  ["Referral source", agent.referralSource ?? "Not provided"],
                  [
                    "Seller assignments",
                    canManageSellers
                      ? activeAssignments.length.toLocaleString()
                      : "Restricted",
                  ],
                  [
                    "Managed listings",
                    canViewListings
                      ? agent._count.listings.toLocaleString()
                      : "Restricted",
                  ],
                  [
                    "Customer inquiries",
                    canViewCustomers
                      ? agent._count.customerInquiries.toLocaleString()
                      : "Restricted",
                  ],
                  [
                    "Transactions",
                    canViewPayments
                      ? agent._count.transactionsAsAgent.toLocaleString()
                      : "Restricted",
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">
                      {label}
                    </dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-800">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {agent.latitude !== null && agent.longitude !== null ? (
                <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold">
                  <a
                    className="text-[#1768ac] hover:underline"
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${agent.latitude},${agent.longitude}`)}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Current location in Google Maps
                  </a>
                  <a
                    className="text-[#1768ac] hover:underline"
                    href={`https://www.openstreetmap.org/?mlat=${agent.latitude}&mlon=${agent.longitude}#map=16/${agent.latitude}/${agent.longitude}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    OpenStreetMap
                  </a>
                </div>
              ) : null}
              <div className="mt-6 border-t border-slate-100 pt-5">
                <h3 className="mb-3 text-sm font-bold text-slate-800">
                  Application review
                </h3>
                <AgentStatusActions agentId={agent.id} status={agent.status} />
              </div>
            </section>

            {canViewAudit ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <h2 className="text-base font-bold text-slate-900">Account activity</h2>
                  <p className="mt-1 text-xs text-slate-500">Registration, sign-in, and administrative status events include IP/browser data and the agent-reported work location where available. Device geolocation is not collected.</p>
                  {activityEvents.length ? (
                    <ol className="mt-4 divide-y divide-slate-100">
                      {activityEvents.map((event) => (
                        <li className="py-3 first:pt-0 last:pb-0" key={event.id}>
                          <div className="flex flex-wrap justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-800">{event.action.replaceAll("_", " ")}</span>
                            <time className="text-xs text-slate-500">{formatDate(event.createdAt)}</time>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{event.actorName ?? "System"}{event.ipAddress ? ` · IP ${event.ipAddress}` : ""}</p>
                          {event.userAgent ? <p className="mt-1 break-all text-xs text-slate-400">{event.userAgent}</p> : null}
                          {event.details ? <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{JSON.stringify(event.details)}</pre> : null}
                        </li>
                      ))}
                    </ol>
                  ) : <p className="mt-3 text-sm text-slate-500">No agent account events recorded.</p>}
              </section>
            ) : null}

            {canViewKyc ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Identity verification</h2>
                {kycRecords.length ? (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {kycRecords.map((record) => (
                      <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" key={record.id}>
                        <div>
                          <p className="text-sm font-semibold text-slate-800">{record.legalName ?? agent.name}</p>
                          <p className="mt-1 text-xs text-slate-500">{record.documentType ?? "Document type not recorded"} · Submitted {formatDate(record.submittedAt)}</p>
                          {record.documentNumber ? <p className="mt-1 text-xs text-slate-500">Document number: {record.documentNumber}</p> : null}
                          {record.reviewerNotes ? <p className="mt-1 text-xs text-slate-600">{record.reviewerNotes}</p> : null}
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{record.status}</span>
                        <Link className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1768ac] hover:bg-blue-50" href={`/admin/kyc/${record.id}`}>Review KYC</Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-slate-500">No identity documents have been submitted.</p>}
              </section>
            ) : null}

            {canViewListings ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Managed listings</h2>
                {agentListings.length ? (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {agentListings.map((listing) => (
                      <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" key={listing.id}>
                        <span className="min-w-0 flex-1">
                          <Link className="block truncate text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/listings/${listing.id}`}>{listing.title}</Link>
                          <span className="mt-1 block text-xs text-slate-500">{listing.seller?.name ?? "Seller not linked"} · {formatDate(listing.createdAt)}</span>
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{listingStatusLabels[listing.status]}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-slate-500">No listings are assigned to this agent.</p>}
                {agent._count.listings > agentListings.length ? <p className="mt-3 text-xs text-slate-500">Showing {agentListings.length} of {agent._count.listings.toLocaleString()} listings.</p> : null}
              </section>
            ) : null}

            {canViewCustomers ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Customer inquiries</h2>
                {customerInquiries.length ? (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {customerInquiries.map((inquiry) => (
                      <li className="py-3 first:pt-0 last:pb-0" key={inquiry.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-800">
                            {inquiry.customer?.name ?? inquiry.guestName ?? "Guest customer"}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{inquiry.status}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {inquiry.customer?.email ?? inquiry.guestEmail ?? "No email"} · {inquiry.customer?.phone ?? inquiry.guestPhone ?? "No phone"} · {formatDate(inquiry.createdAt)}
                        </p>
                        <p className="mt-2 text-sm text-slate-700">{inquiry.message}</p>
                        {inquiry.listing ? <Link className="mt-2 inline-block text-xs font-semibold text-[#1768ac] hover:underline" href={`/admin/listings/${inquiry.listing.id}`}>{inquiry.listing.title}</Link> : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-slate-500">No customer inquiries are assigned to this agent.</p>}
                {agent._count.customerInquiries > customerInquiries.length ? <Link className="mt-3 inline-block text-xs font-semibold text-[#1768ac] hover:underline" href="/admin/agents?section=customers">View all inquiries</Link> : null}
              </section>
            ) : null}

            {canViewPayments ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Transactions and earnings</h2>
                {transactions.length ? (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {transactions.map((transaction) => (
                      <li className="py-3 first:pt-0 last:pb-0" key={transaction.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/transactions/${transaction.id}`}>{transaction.listing.title}</Link>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{transaction.status}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{transaction.transactionType} · RWF {Number(transaction.amount).toLocaleString("en-RW")} · {transaction.customer?.name ?? "Customer not linked"}</p>
                        {transaction.commission ? <p className="mt-1 text-xs font-semibold text-emerald-700">Commission {Number(transaction.commission.amount).toLocaleString("en-RW")} RWF ({transaction.commission.rate.toString()}%, {transaction.commission.status})</p> : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-slate-500">No transactions are recorded for this agent.</p>}
                {commissions.length ? (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <h3 className="text-sm font-bold text-slate-800">Commission records</h3>
                    <ul className="mt-2 divide-y divide-slate-100">
                      {commissions.map((commission) => (
                        <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={commission.id}>
                          <span className="text-slate-600">
                            {commission.transaction.listing.title} · {commission.rate.toString()}% of {commission.basis}
                            {commission.paymentNote ? <span className="mt-1 block text-xs">Payment note: {commission.paymentNote}</span> : null}
                          </span>
                          <span className="font-semibold text-slate-800">
                            RWF {Number(commission.amount).toLocaleString("en-RW")} · {commission.status}
                            {commission.paidAt ? <span className="mt-1 block text-xs font-normal text-slate-500">Paid {formatDate(commission.paidAt)}</span> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <Link className="mt-3 inline-block text-xs font-semibold text-[#1768ac] hover:underline" href="/admin/agents?section=commission">View commission register</Link>
              </section>
            ) : null}

            {canViewMessages ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-base font-bold text-slate-900">Agent messages and support</h2>
                {supportThreadsWithCounts.length ? (
                  <ul className="mt-4 divide-y divide-slate-100">
                    {supportThreadsWithCounts.map((thread) => (
                      <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" key={thread.id}>
                        <span>
                          <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/admin/messages/${thread.id}`}>{thread.subject}</Link>
                          <span className="mt-1 block text-xs text-slate-500">{thread.status} · {thread._count.messages} messages · Updated {formatDate(thread.updatedAt)}</span>
                        </span>
                        <ViewRecordLink href={`/admin/messages/${thread.id}`} label="conversation" />
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm text-slate-500">No agent support conversations are recorded.</p>}
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Agent approval history
              </h2>
              {canViewAudit && statusHistory.length > 0 ? (
                <ol className="mt-4 divide-y divide-slate-100">
                  {statusHistory.map((entry) => (
                    <li className="py-4 first:pt-0 last:pb-0" key={entry.id}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {entry.fromStatus
                            ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                            : `Set to ${statusLabels[entry.toStatus]}`}
                        </p>
                        <time
                          className="text-xs text-slate-500"
                          dateTime={entry.createdAt.toISOString()}
                        >
                          {formatDate(entry.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        By {entry.admin.name}
                      </p>
                      {entry.reason ? (
                        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                          {entry.reason}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  {canViewAudit ? "No approval actions have been recorded." : "You do not have permission to view audit history."}
                </p>
              )}
            </section>
          </div>

          {canManageSellers ? <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-bold text-slate-900">
              Seller assignments
            </h2>
            {assignments.length > 0 ? (
              <ol className="mt-4 space-y-3">
                {assignments.map((assignment) => (
                  <li
                    className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"
                    key={assignment.id}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        className="text-sm font-semibold text-[#1768ac] hover:underline"
                        href={`/admin/sellers/${assignment.seller.id}`}
                      >
                        {assignment.seller.name}
                      </Link>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          assignment.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {assignment.status === "ACTIVE" ? "Current" : "Ended"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {assignment.seller.email ??
                        assignment.seller.phone ??
                        "No seller contact"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Assigned {formatDate(assignment.assignedAt)} by{" "}
                      {assignment.assignedByAdmin?.name ?? "Seller"}
                    </p>
                    {assignment.endedAt ? (
                      <p className="mt-1 text-xs text-slate-500">
                        Ended {formatDate(assignment.endedAt)}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                No seller assignments have been recorded.
              </p>
            )}
          </section> : null}
        </div>

        <RecordPdfActions
          fields={[
            { label: "Status", value: statusLabels[agent.status] },
            { label: "Full name", value: agent.name },
            { label: "Email", value: agent.email ?? "Not provided" },
            { label: "Phone", value: agent.phone ?? "Not provided" },
            { label: "Referral source", value: agent.referralSource ?? "Not provided" },
            { label: "Country", value: agent.country ?? "Not provided" },
            { label: "Province", value: agent.province ?? "Not provided" },
            { label: "District", value: agent.district ?? "Not provided" },
            {
              label: "Sector / Cell / Village",
              value:
                [agent.sector, agent.cell, agent.village]
                  .filter(Boolean)
                  .join(" / ") || "Not provided",
            },
            {
              label: "Active seller assignments",
              value: canManageSellers
                ? activeAssignments.length.toLocaleString()
                : "Restricted",
            },
            {
              label: "Managed listings",
              value: canViewListings
                ? agent._count.listings.toLocaleString()
                : "Restricted",
            },
            { label: "Registered", value: formatDate(agent.createdAt) },
            {
              label: "Identity verification",
              value: canViewKyc
                ? kycRecords
                    .map((record) => `${record.status} · ${record.documentType ?? "No document type"}`)
                    .join("\n") || "No KYC record"
                : "Restricted",
            },
            {
              label: "Customer inquiries",
              value: canViewCustomers
                ? agent._count.customerInquiries.toLocaleString()
                : "Restricted",
            },
            {
              label: "Recent transactions and commissions",
              value: canViewPayments
                ? transactions
                    .map(
                      (transaction) =>
                        `${transaction.transactionType} · ${transaction.listing.title} · ${transaction.status}${transaction.commission ? ` · commission ${transaction.commission.amount.toString()} RWF (${transaction.commission.rate.toString()}%)` : ""}`,
                    )
                    .join("\n") || "No transaction records"
                : "Restricted",
            },
            {
              label: "Commission payment records",
              value: canViewPayments
                ? commissions
                    .map(
                      (commission) =>
                        `${commission.transaction.listing.title} · ${commission.rate.toString()}% of ${commission.basis} · ${commission.amount.toString()} RWF · ${commission.status}${commission.paidAt ? ` · paid ${formatDate(commission.paidAt)}` : ""}${commission.paymentNote ? ` · ${commission.paymentNote}` : ""}`,
                    )
                    .join("\n") || "No commission records"
                : "Restricted",
            },
            {
              label: "Managed listings (recent)",
              value:
                canViewListings
                  ? agentListings
                  .map(
                    (listing) =>
                      `${listing.title} · ${listingStatusLabels[listing.status]} · ${listing.seller?.name ?? "No seller"} · ${formatDate(listing.createdAt)}`,
                  )
                  .join("\n") || "No managed listings"
                  : "Restricted",
            },
            {
              label: "Approval history",
              value:
                canViewAudit
                  ? statusHistory
                  .map((entry) => {
                    const transition = entry.fromStatus
                      ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                      : `Set to ${statusLabels[entry.toStatus]}`;
                    return `${transition} · ${formatDate(entry.createdAt)} · ${entry.admin.name}${entry.reason ? ` · ${entry.reason}` : ""}`;
                  })
                  .join("\n") || "No approval actions"
                  : "Restricted",
            },
            {
              label: "Seller assignment history",
              value:
                canManageSellers
                  ? assignments
                  .map(
                    (assignment) =>
                      `${assignment.seller.name} · ${assignment.seller.email ?? "No email"} · ${assignment.seller.phone ?? "No phone"} · ${assignment.status === "ACTIVE" ? "Current" : "Ended"} · assigned ${formatDate(assignment.assignedAt)} by ${assignment.assignedByAdmin?.name ?? "Seller"}${assignment.endedAt ? ` · ended ${formatDate(assignment.endedAt)}` : ""}`,
                  )
                  .join("\n") || "No assignment history"
                  : "Restricted",
            },
          ]}
          publicPath={`/admin/agents/${agent.id}`}
          recordId={agent.publicId}
          recordType="Agent"
          title={agent.name}
        />
      </div>
    </AdminShell>
  );
}

export default function AgentDetailPage(props: Props) {
  return <AgentDetails params={props.params} />;
}
