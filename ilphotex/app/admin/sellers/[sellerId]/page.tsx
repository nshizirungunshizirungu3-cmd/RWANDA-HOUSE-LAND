import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { getPrisma } from "@/lib/prisma";
import { findMongoSupportThreads } from "@/lib/mongo-support";
import AdminShell from "../../admin-shell";
import AdminRecordHeader from "../../admin-record-header";
import RecordPdfActions from "../../record-pdf-actions";
import ViewRecordLink from "../../view-record-link";
import SellerAssignmentForm from "../seller-assignment-form";
import SellerStatusActions from "../seller-status-actions";

type Props = { params: Promise<{ sellerId: string }> };
type SellerStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

const statusLabels: Record<SellerStatus, string> = {
  PENDING: "Pending approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};
const statusColors: Record<SellerStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-violet-50 text-violet-700",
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

function humanize(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

async function SellerDetails({ params }: Props) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!(await hasAdminPermission(admin.id, "sellers.manage"))) {
    redirect("/admin");
  }
  const [
    canReviewKyc,
    canViewPayments,
    canViewMessages,
    canViewAudit,
  ] = await Promise.all([
    hasAdminPermission(admin.id, "kyc.review"),
    hasAdminPermission(admin.id, "payments.manage"),
    hasAdminPermission(admin.id, "messages.manage"),
    hasAdminPermission(admin.id, "audit.view"),
  ]);

  const { sellerId } = await params;
  const prisma = getPrisma();
  const [
    seller,
    agents,
    kycRecords,
    sellerPayments,
    sellerTransactions,
    sellerSupportThreads,
    sellerAuditEvents,
  ] = await Promise.all([
    prisma.marketplaceUser.findFirst({
      where: { id: sellerId, role: "SELLER" },
      include: {
        assignments: {
          orderBy: { assignedAt: "desc" },
          include: {
            agent: { select: { id: true, name: true, email: true, phone: true } },
            assignedByAdmin: { select: { name: true } },
          },
        },
        sellerStatusHistory: {
          orderBy: { createdAt: "desc" },
          include: { admin: { select: { name: true } } },
        },
        listings: {
          orderBy: { createdAt: "desc" },
          take: 8,
          select: {
            id: true,
            title: true,
            status: true,
            listingType: true,
            price: true,
            location: true,
            createdAt: true,
          },
        },
        _count: { select: { listings: true } },
      },
    }),
    prisma.agent.findMany({
      where: { status: "APPROVED" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    canReviewKyc
      ? prisma.kycRecord.findMany({
          where: { marketplaceUserId: sellerId },
          orderBy: { submittedAt: "desc" },
          take: 3,
          select: {
            id: true,
            status: true,
            legalName: true,
            documentType: true,
            country: true,
            reviewerNotes: true,
            submittedAt: true,
            reviewedAt: true,
            documents: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                fileName: true,
                mimeType: true,
                size: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.payment.findMany({
      where: canViewPayments
        ? {
            payerId: sellerId,
            purpose: { in: ["LISTING_SALE_FEE", "LISTING_RENTAL_FEE"] },
          }
        : { id: "" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        amount: true,
        currency: true,
        purpose: true,
        status: true,
        reference: true,
        paidAt: true,
        createdAt: true,
      },
    }),
    prisma.propertyTransaction.findMany({
      where: canViewPayments ? { sellerId } : { id: "" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        amount: true,
        transactionType: true,
        status: true,
        createdAt: true,
        completedAt: true,
        listing: { select: { title: true } },
        agent: { select: { name: true } },
        customer: { select: { name: true } },
        commission: { select: { amount: true, status: true } },
      },
    }),
    canViewMessages
      ? findMongoSupportThreads({ sellerId }, { limit: 8 })
      : [],
    prisma.adminAuditEvent.findMany({
      where: canViewAudit
        ? { resourceType: "seller", resourceId: sellerId }
        : { id: "" },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        action: true,
        actorName: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        details: true,
        admin: { select: { name: true } },
      },
    }),
  ]);
  if (!seller) {
    notFound();
  }

  const activeAssignment = seller.assignments.find(
    (assignment) => assignment.status === "ACTIVE",
  );
  const sellerStatus = seller.sellerStatus;

  return (
    <AdminShell
      active="sellers"
      currentSubsection="all-info"
      adminName={admin.name}
      breadcrumb="ILS Admin / Sellers"
      title="Seller Record"
    >
      <div className="mx-auto max-w-5xl py-1">
        <Link
          className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          href="/admin/sellers"
        >
          Back to sellers
        </Link>
        <AdminRecordHeader
          recordId={seller.publicId}
          recordType="Seller"
          status={
            sellerStatus ? statusLabels[sellerStatus] : "Needs review"
          }
          statusClass={
            sellerStatus
              ? statusColors[sellerStatus]
              : "bg-slate-100 text-slate-600"
          }
          title={seller.name}
        />

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Seller profile
              </h2>
              <dl className="mt-5 grid gap-5 sm:grid-cols-2">
                {[
                  ["Full name", seller.name],
                  ["Email", seller.email ?? "Not provided"],
                  ["Phone", seller.phone ?? "Not provided"],
                  ["Registered", formatDate(seller.createdAt)],
                  ["Account", seller.isActive ? "Active" : "Inactive"],
                  ["Listings", seller._count.listings.toLocaleString()],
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
              <div className="mt-6 border-t border-slate-100 pt-5">
                <h3 className="text-sm font-bold text-slate-800">
                  Seller location
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {[
                    seller.village,
                    seller.cell,
                    seller.sector,
                    seller.district,
                    seller.province,
                    seller.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Location has not been provided."}
                </p>
              </div>
              <div className="mt-6 border-t border-slate-100 pt-5">
                <h3 className="mb-3 text-sm font-bold text-slate-800">
                  Application review
                </h3>
                <SellerStatusActions
                  sellerId={seller.id}
                  status={sellerStatus}
                />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">Seller listings</h2>
                <Link
                  className="text-sm font-semibold text-[#1768ac] hover:underline"
                  href={`/admin/sellers?section=listings&sellerId=${encodeURIComponent(seller.id)}`}
                >
                  View all listings
                </Link>
              </div>
              {seller._count.listings > seller.listings.length ? (
                <p className="mt-1 text-xs text-slate-500">
                  Showing {seller.listings.length} of{" "}
                  {seller._count.listings.toLocaleString()}
                </p>
              ) : null}
              {seller.listings.length > 0 ? (
                <ul className="mt-4 divide-y divide-slate-100">
                  {seller.listings.map((listing) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      key={listing.id}
                    >
                      <span className="min-w-0 flex-1">
                        <Link
                          className="block truncate text-sm font-semibold text-[#1768ac] hover:underline"
                          href={`/admin/listings/${listing.id}`}
                        >
                          {listing.title}
                        </Link>
                        <span className="mt-1 block text-xs text-slate-500">
                          {[
                            humanize(listing.status),
                            listing.listingType
                              ? listing.listingType === "SALE"
                                ? "For sale"
                                : "For rent"
                              : null,
                            listing.price
                              ? `RWF ${Number(listing.price).toLocaleString("en-RW")}`
                              : null,
                            listing.location,
                            formatDate(listing.createdAt),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No listings are linked to this seller.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Seller transactions
              </h2>
              {!canViewPayments ? (
                <p className="mt-3 text-sm text-slate-500">You do not have permission to view seller transactions.</p>
              ) : sellerTransactions.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="admin-data-table w-full min-w-[700px] text-left">
                    <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Listing / type</th>
                        <th className="px-4 py-3">Customer / agent</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sellerTransactions.map((transaction) => (
                        <tr key={transaction.id}>
                          <td className="px-4 py-3 text-sm font-semibold text-slate-800">
                            {transaction.listing.title}
                            <span className="mt-1 block text-xs font-normal text-slate-500">
                              {transaction.transactionType === "SALE" ? "Sale" : "Rental"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-700">
                            {transaction.customer?.name ?? "Customer not linked"}
                            <span className="mt-1 block text-xs text-slate-500">
                              Agent: {transaction.agent?.name ?? "Not assigned"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm font-semibold text-slate-800">
                            RWF {Number(transaction.amount).toLocaleString("en-RW")}
                            {transaction.commission ? (
                              <span className="mt-1 block text-xs font-normal text-slate-500">
                                Agent commission: RWF {Number(transaction.commission.amount).toLocaleString("en-RW")} ({humanize(transaction.commission.status)})
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-700">{humanize(transaction.status)}</td>
                          <td className="px-4 py-3"><ViewRecordLink href={`/admin/transactions/${transaction.id}`} label="transaction" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No recorded seller transactions.</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">Seller listing payments</h2>
                {canViewPayments ? (
                  <Link
                    className="text-sm font-semibold text-[#1768ac] hover:underline"
                    href={`/admin/sellers?section=payments&sellerId=${encodeURIComponent(seller.id)}`}
                  >
                    View all payments
                  </Link>
                ) : null}
              </div>
              {!canViewPayments ? (
                <p className="mt-3 text-sm text-slate-500">You do not have permission to view seller payments.</p>
              ) : sellerPayments.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="admin-data-table w-full min-w-[650px] text-left">
                    <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                      <tr><th className="px-4 py-3">Purpose</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sellerPayments.map((payment) => (
                        <tr key={payment.id}>
                          <td className="px-4 py-3 text-sm text-slate-700">{payment.purpose.replaceAll("_", " ")}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-slate-800">{payment.currency} {Number(payment.amount).toLocaleString("en-RW")}</td>
                          <td className="px-4 py-3 text-xs text-slate-500">{payment.reference ?? "Not provided"}</td>
                          <td className="px-4 py-3 text-sm text-slate-700">{humanize(payment.status)}</td>
                          <td className="px-4 py-3"><ViewRecordLink href={`/admin/payments/${payment.id}`} label="payment" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No listing fee payments recorded.</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">Seller conversations & support</h2>
                {canViewMessages ? (
                  <Link
                    className="text-sm font-semibold text-[#1768ac] hover:underline"
                    href={`/admin/sellers?section=support&sellerId=${encodeURIComponent(seller.id)}`}
                  >
                    View all conversations
                  </Link>
                ) : null}
              </div>
              {!canViewMessages ? (
                <p className="mt-3 text-sm text-slate-500">You do not have permission to view seller conversations.</p>
              ) : sellerSupportThreads.length ? (
                <ul className="mt-4 divide-y divide-slate-100">
                  {sellerSupportThreads.map((thread) => (
                    <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" key={thread.id}>
                      <span>
                        <span className="block text-sm font-semibold text-slate-800">{thread.subject}</span>
                        <span className="mt-1 block text-xs text-slate-500">{humanize(thread.status)} · Updated {formatDate(thread.updatedAt)}</span>
                      </span>
                      <ViewRecordLink href={`/admin/messages/${thread.id}`} label="seller conversation" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No seller conversations or support requests.</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">KYC verification</h2>
              {!canReviewKyc ? (
                <p className="mt-3 text-sm text-slate-500">You do not have permission to view this seller’s KYC record.</p>
              ) : kycRecords.length ? (
                <ul className="mt-4 space-y-4">
                  {kycRecords.map((record) => (
                    <li className="rounded-xl border border-slate-100 bg-slate-50 p-4" key={record.id}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">{record.legalName ?? seller.name}</p>
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">{humanize(record.status)}</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        {[record.documentType, record.country, `Submitted ${formatDate(record.submittedAt)}`].filter(Boolean).join(" · ")}
                      </p>
                      {record.reviewerNotes ? <p className="mt-2 text-sm text-slate-600">{record.reviewerNotes}</p> : null}
                      {record.documents.length ? (
                        <ul className="mt-3 space-y-2">
                          {record.documents.map((document) => (
                            <li key={document.id}>
                              <a className="text-sm font-semibold text-[#1768ac] hover:underline" href={`/api/admin/kyc/${record.id}/documents/${document.id}`}>
                                Download {document.fileName}
                              </a>
                              <span className="ml-2 text-xs text-slate-500">{Math.ceil(document.size / 1024)} KB</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-xs text-slate-500">No documents uploaded.</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No KYC record has been submitted.</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Seller approval history
              </h2>
              {seller.sellerStatusHistory.length > 0 ? (
                <ol className="mt-4 divide-y divide-slate-100">
                  {seller.sellerStatusHistory.map((entry) => (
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
                  No approval actions have been recorded.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">
                  Seller audit history
                </h2>
                {canViewAudit ? (
                  <Link
                    className="text-sm font-semibold text-[#1768ac] hover:underline"
                    href={`/admin/sellers?section=audit&sellerId=${encodeURIComponent(seller.id)}`}
                  >
                    View all activity
                  </Link>
                ) : null}
              </div>
              {!canViewAudit ? (
                <p className="mt-3 text-sm text-slate-500">
                  You do not have permission to view this seller’s audit history.
                </p>
              ) : sellerAuditEvents.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="admin-data-table w-full min-w-[700px] text-left">
                    <thead className="bg-[#f3f7fc] text-xs font-bold uppercase tracking-[0.08em] text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Activity</th>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">IP address</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sellerAuditEvents.map((event) => (
                        <tr key={event.id}>
                          <td className="px-4 py-3 text-sm font-semibold text-slate-800">{humanize(event.action)}</td>
                          <td className="px-4 py-3 text-sm text-slate-700">{event.admin?.name ?? event.actorName ?? "System"}</td>
                          <td className="px-4 py-3 text-xs text-slate-500">{event.ipAddress ?? "Not recorded"}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-500">{formatDate(event.createdAt)}</td>
                          <td className="px-4 py-3">
                            <ViewRecordLink href={`/admin/audit/${event.id}`} label="seller audit event" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">No seller audit activity has been recorded.</p>
              )}
              {canViewAudit ? (
                <p className="mt-3 text-xs text-slate-500">
                  Location is not collected. Device details are available in the full audit record.
                </p>
              ) : null}
            </section>
          </div>

          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Seller–Agent assignment
              </h2>
              <SellerAssignmentForm
                agents={agents}
                currentAgentId={activeAssignment?.agentId ?? null}
                disabled={sellerStatus !== "APPROVED"}
                sellerId={seller.id}
              />
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Assignment history
              </h2>
              {seller.assignments.length > 0 ? (
                <ol className="mt-4 space-y-3">
                  {seller.assignments.map((assignment) => (
                    <li
                      className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"
                      key={assignment.id}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {assignment.agent.name}
                        </p>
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
                        Assigned {formatDate(assignment.assignedAt)} by{" "}
                        {assignment.assignedByAdmin?.name ?? "Seller"}
                      </p>
                      {assignment.endedAt ? (
                        <p className="mt-1 text-xs text-slate-500">
                          Ended {formatDate(assignment.endedAt)}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-slate-500">
                        {assignment.agent.email ??
                          assignment.agent.phone ??
                          "No agent contact"}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No agent assignment history.
                </p>
              )}
            </section>
          </div>
        </div>
        <RecordPdfActions
          fields={[
            {
              label: "Status",
              value: sellerStatus
                ? statusLabels[sellerStatus]
                : "Needs review",
            },
            { label: "Full name", value: seller.name },
            { label: "Email", value: seller.email ?? "Not provided" },
            { label: "Phone", value: seller.phone ?? "Not provided" },
            {
              label: "Account",
              value: seller.isActive ? "Active" : "Inactive",
            },
            {
              label: "Location",
              value:
                [
                  seller.village,
                  seller.cell,
                  seller.sector,
                  seller.district,
                  seller.province,
                  seller.country,
                ]
                  .filter(Boolean)
                  .join(", ") || "Not provided",
            },
            {
              label: "Assigned agent",
              value: activeAssignment?.agent.name ?? "Not assigned",
            },
            {
              label: "Listings",
              value: seller._count.listings.toLocaleString(),
            },
            { label: "Registered", value: formatDate(seller.createdAt) },
            {
              label: "KYC records",
              value: canReviewKyc
                ? kycRecords
                    .map(
                      (record) =>
                        `${humanize(record.status)} · ${record.legalName ?? seller.name} · ${record.documentType ?? "Document type not set"} · submitted ${formatDate(record.submittedAt)} · ${record.documents.length} document(s)`,
                    )
                    .join("\n") || "No KYC record"
                : "Restricted",
            },
            {
              label: "Seller listing payments",
              value:
                canViewPayments
                  ? sellerPayments
                  .map(
                    (payment) =>
                      `${payment.purpose.replaceAll("_", " ")} · ${payment.currency} ${Number(payment.amount).toLocaleString("en-RW")} · ${humanize(payment.status)} · ${payment.reference ?? "No reference"} · ${formatDate(payment.paidAt ?? payment.createdAt)}`,
                  )
                  .join("\n") || "No listing fee payments"
                : "Restricted",
            },
            {
              label: "Seller transactions",
              value:
                canViewPayments
                  ? sellerTransactions
                  .map(
                    (transaction) =>
                      `${transaction.listing.title} · ${transaction.transactionType === "SALE" ? "Sale" : "Rental"} · RWF ${Number(transaction.amount).toLocaleString("en-RW")} · ${humanize(transaction.status)} · customer ${transaction.customer?.name ?? "not linked"} · agent ${transaction.agent?.name ?? "not assigned"}`,
                  )
                  .join("\n") || "No recorded transactions"
                : "Restricted",
            },
            {
              label: "Seller listings (recent)",
              value:
                seller.listings
                  .map(
                    (listing) =>
                      `${listing.title} · ${humanize(listing.status)} · ${formatDate(listing.createdAt)}`,
                  )
                  .join("\n") || "No listings",
            },
            {
              label: "Approval history",
              value:
                seller.sellerStatusHistory
                  .map((entry) => {
                    const transition = entry.fromStatus
                      ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                      : `Set to ${statusLabels[entry.toStatus]}`;
                    return `${transition} · ${formatDate(entry.createdAt)} · ${entry.admin.name}${entry.reason ? ` · ${entry.reason}` : ""}`;
                  })
                  .join("\n") || "No approval actions",
            },
            {
              label: "Assignment history",
              value:
                seller.assignments
                  .map(
                    (assignment) =>
                      `${assignment.agent.name} · ${assignment.agent.email ?? "No email"} · ${assignment.agent.phone ?? "No phone"} · ${assignment.status === "ACTIVE" ? "Current" : "Ended"} · assigned ${formatDate(assignment.assignedAt)} by ${assignment.assignedByAdmin?.name ?? "Seller"}${assignment.endedAt ? ` · ended ${formatDate(assignment.endedAt)}` : ""}`,
                  )
                  .join("\n") || "No assignment history",
            },
            {
              label: "Seller audit activity",
              value: canViewAudit
                ? sellerAuditEvents
                    .map(
                      (event) =>
                        `${humanize(event.action)} · ${event.admin?.name ?? event.actorName ?? "System"} · ${event.ipAddress ?? "IP not recorded"} · ${formatDate(event.createdAt)}`,
                    )
                    .join("\n") || "No audit activity"
                : "Restricted",
            },
          ]}
          publicPath={`/admin/sellers/${seller.id}`}
          recordId={seller.publicId}
          recordType="Seller"
          title={seller.name}
        />
      </div>
    </AdminShell>
  );
}

export default function SellerDetailPage(props: Props) {
  return <SellerDetails params={props.params} />;
}
