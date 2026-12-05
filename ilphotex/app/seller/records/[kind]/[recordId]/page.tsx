import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPrisma } from "@/lib/prisma";
import { requireApprovedSeller } from "@/lib/seller-dashboard-auth";
import { sanitizeSellerRichText } from "@/lib/seller-rich-text";
import { sellerHouseFeatureEntries } from "@/lib/seller-listing-validation";
import { hasActiveSellerAgent } from "@/lib/support-chat-access";
import { findMongoSupportThreads } from "@/lib/mongo-support";
import { getSupportConversationMessages } from "@/lib/support-message-view";
import AdminRecordHeader from "@/app/admin/admin-record-header";
import RecordPdfActions from "@/app/admin/record-pdf-actions";
import SellerShell from "../../../seller-shell";
import { SellerReplyForm } from "../../../seller-forms";
import SellerAgentChat from "../../../support-chat";

type Props = {
  params: Promise<{ kind: string; recordId: string }>;
  searchParams: Promise<{ from?: string }>;
};
type DetailField = { label: string; value: string };

function formattedDate(date: Date | null) {
  return date
    ? new Intl.DateTimeFormat("en-RW", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Kigali",
      }).format(date)
    : "Not recorded";
}

function readableLabel(value: string) {
  return value.toLowerCase().replaceAll("_", " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function DetailFields({ fields }: { fields: DetailField[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {fields.map((field) => (
        <div className="min-w-0 rounded-xl bg-slate-50 p-4" key={field.label}>
          <dt className="text-xs font-semibold text-slate-500">{field.label}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-slate-800">{field.value || "Not provided"}</dd>
        </div>
      ))}
    </dl>
  );
}

function statusClass(status: string) {
  if (status === "APPROVED" || status === "COMPLETED" || status === "RESOLVED") {
    return "bg-emerald-100 text-emerald-900";
  }
  if (status === "REJECTED" || status === "FAILED" || status === "SUSPENDED") {
    return "bg-red-100 text-red-900";
  }
  if (status === "PENDING" || status === "OPEN" || status === "IN_PROGRESS") {
    return "bg-amber-100 text-amber-900";
  }
  return "bg-slate-100 text-slate-800";
}

export default async function SellerRecordPage({ params, searchParams }: Props) {
  const seller = await requireApprovedSeller();
  const [{ kind, recordId }, query] = await Promise.all([params, searchParams]);
  const prisma = getPrisma();
  let title = "";
  let status = "Recorded";
  let fields: DetailField[] = [];
  let publicPath = "";
  let listingMedia: {
    id: string;
    kind: "PHOTO" | "DOCUMENT";
    fileName: string;
    mimeType: string;
    size: number;
  }[] = [];
  let mapPoint: { latitude: number; longitude: number } | null = null;
  let listingId: string | null = null;
  let listingStatus: string | null = null;
  let supportThreadId: string | null = null;
  let supportStatus: string | null = null;
  let supportChannel: string | null = null;
  let supportAgentId: string | null = null;
  let supportAgentName: string | null = null;
  let agentConnected = false;
  let supportAttachments: { id: string; fileName: string; mimeType: string; size: number }[] = [];

  if (kind === "listing") {
    const listing = await prisma.listing.findFirst({
      where: { publicId: recordId, sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        publicId: true,
        title: true,
        category: true,
        categoryDetails: true,
        houseFeatures: true,
        landUpi: true,
        listingType: true,
        rentalPeriod: true,
        availableFrom: true,
        availableUntil: true,
        price: true,
        location: true,
        latitude: true,
        longitude: true,
        description: true,
        status: true,
        viewCount: true,
        createdAt: true,
        updatedAt: true,
        media: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, fileName: true, mimeType: true, size: true } },
        statusHistory: { orderBy: { createdAt: "desc" }, take: 5, select: { toStatus: true, reason: true, createdAt: true } },
        assignedAgent: { select: { name: true, email: true, phone: true } },
      },
    });
    if (!listing) notFound();
    const descriptionText = sanitizeSellerRichText(listing.description ?? "")?.plainText;
    const categoryDetailsText = sanitizeSellerRichText(listing.categoryDetails ?? "")?.plainText;
    title = listing.title;
    status = listing.status;
    listingId = listing.id;
    listingStatus = listing.status;
    listingMedia = listing.media;
    mapPoint = listing.latitude !== null && listing.longitude !== null
      ? { latitude: listing.latitude, longitude: listing.longitude }
      : null;
    fields = [
      { label: "Product ID", value: listing.publicId },
      { label: "Category", value: listing.category?.replaceAll("_", " ") ?? "Other" },
      { label: "Listing type", value: listing.listingType === "SALE" ? "For sale" : "For rent" },
      ...(listing.listingType === "RENT" ? [
        { label: "Rental billing", value: listing.rentalPeriod === "DAY" ? "Per day" : listing.rentalPeriod === "MONTH" ? "Per month" : listing.rentalPeriod === "YEAR" ? "Per year" : "Not provided" },
        { label: "Available from", value: formattedDate(listing.availableFrom) },
        { label: "Available until", value: formattedDate(listing.availableUntil) },
      ] : []),
      { label: "Price", value: listing.price === null ? "Not provided" : `RWF ${Number(listing.price).toLocaleString("en-RW")}` },
      { label: "Location", value: listing.location ?? "Not provided" },
      { label: "Views", value: listing.viewCount.toLocaleString("en-RW") },
      { label: "Description", value: descriptionText || "Not provided" },
      { label: listing.category === "LAND" ? "Land details" : listing.category === "HOUSE" ? "House features" : listing.category === "CAR" ? "Vehicle details" : "Item details", value: categoryDetailsText || "Not provided" },
      ...(listing.category === "HOUSE" && sellerHouseFeatureEntries(listing.houseFeatures).length
        ? [{
            label: "House feature quantities",
            value: sellerHouseFeatureEntries(listing.houseFeatures)
              .map(({ label, count }) => `${label}: ${count}`)
              .join(" · "),
          }]
        : []),
      ...(listing.category === "LAND" ? [{ label: "Land UPI", value: listing.landUpi ?? "Not provided" }] : []),
      { label: "Submitted", value: formattedDate(listing.createdAt) },
      { label: "Last updated", value: formattedDate(listing.updatedAt) },
      { label: "Assigned Agent", value: listing.assignedAgent?.name ?? "Not assigned" },
      { label: "Agent contact", value: listing.assignedAgent?.email ?? listing.assignedAgent?.phone ?? "Not available" },
    ];
    if (listing.statusHistory.length) {
      fields.push({
        label: "Latest review",
        value: `${listing.statusHistory[0].toStatus}${listing.statusHistory[0].reason ? ` · ${listing.statusHistory[0].reason}` : ""} · ${formattedDate(listing.statusHistory[0].createdAt)}`,
      });
    }
    publicPath = `/seller/records/listing/${encodeURIComponent(listing.publicId)}`;
  } else if (kind === "payment") {
    const payment = await prisma.payment.findFirst({
      where: { publicId: recordId, payerId: seller.id },
      select: {
        publicId: true,
        purpose: true,
        amount: true,
        currency: true,
        method: true,
        status: true,
        reference: true,
        notes: true,
        paidAt: true,
        createdAt: true,
        listing: { select: { publicId: true, title: true } },
      },
    });
    if (!payment) notFound();
    title = payment.listing?.title ?? "Payment";
    status = payment.status;
    fields = [
      { label: "Payment ID", value: payment.publicId },
      { label: "Purpose", value: readableLabel(payment.purpose) },
      { label: "Amount", value: `${payment.currency} ${Number(payment.amount).toLocaleString("en-RW")}` },
      { label: "Method", value: readableLabel(payment.method) },
      { label: "Payment status", value: readableLabel(payment.status) },
      { label: "Reference", value: payment.reference ?? "Not provided" },
      { label: "Notes", value: payment.notes ?? "Not provided" },
      { label: "Listing", value: payment.listing ? `${payment.listing.title} · ${payment.listing.publicId}` : "Not linked" },
      { label: "Submitted", value: formattedDate(payment.createdAt) },
      { label: "Paid at", value: formattedDate(payment.paidAt) },
    ];
    publicPath = `/seller/records/payment/${encodeURIComponent(payment.publicId)}`;
  } else if (kind === "transaction") {
    const transaction = await prisma.propertyTransaction.findFirst({
      where: { publicId: recordId, sellerId: seller.id },
      select: {
        publicId: true,
        transactionType: true,
        amount: true,
        platformFeeRate: true,
        platformFee: true,
        status: true,
        completionNotes: true,
        completedAt: true,
        createdAt: true,
        listing: { select: { publicId: true, title: true } },
      },
    });
    if (!transaction) notFound();
    title = transaction.listing.title;
    status = transaction.status;
    fields = [
      { label: "Transaction ID", value: transaction.publicId },
      { label: "Type", value: transaction.transactionType === "SALE" ? "Sale" : "Rental" },
      { label: "Amount", value: `RWF ${Number(transaction.amount).toLocaleString("en-RW")}` },
      { label: "Platform fee rate", value: `${Number(transaction.platformFeeRate)}%` },
      { label: "Platform fee", value: `RWF ${Number(transaction.platformFee).toLocaleString("en-RW")}` },
      { label: "Status", value: readableLabel(transaction.status) },
      { label: "Completion notes", value: transaction.completionNotes ?? "Not provided" },
      { label: "Product", value: `${transaction.listing.title} · ${transaction.listing.publicId}` },
      { label: "Created", value: formattedDate(transaction.createdAt) },
      { label: "Completed", value: formattedDate(transaction.completedAt) },
    ];
    publicPath = `/seller/records/transaction/${encodeURIComponent(transaction.publicId)}`;
  } else if (kind === "inquiry") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: { publicId: recordId, listing: { is: { sellerId: seller.id } } },
      select: {
        publicId: true,
        message: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        listing: { select: { publicId: true, title: true } },
      },
    });
    if (!inquiry) notFound();
    title = inquiry.listing?.title ?? "Customer inquiry";
    status = inquiry.status;
    fields = [
      { label: "Inquiry ID", value: inquiry.publicId },
      { label: "Status", value: inquiry.status },
      { label: "Product", value: inquiry.listing ? `${inquiry.listing.title} · ${inquiry.listing.publicId}` : "Not linked" },
      { label: "Message", value: inquiry.message },
      { label: "Received", value: formattedDate(inquiry.createdAt) },
      { label: "Updated", value: formattedDate(inquiry.updatedAt) },
    ];
    publicPath = `/seller/records/inquiry/${encodeURIComponent(inquiry.publicId)}`;
  } else if (kind === "support") {
    const [thread] = await findMongoSupportThreads(
      { publicId: recordId, sellerId: seller.id },
      { limit: 1 },
    );
    if (!thread) notFound();
    const [conversation, agent] = await Promise.all([
      getSupportConversationMessages(thread.id, 10_000),
      thread.agentId
        ? prisma.agent.findUnique({
            where: { id: thread.agentId },
            select: { name: true },
          })
        : Promise.resolve(null),
    ]);
    supportThreadId = thread.id;
    supportStatus = thread.status;
    supportChannel = thread.channel;
    supportAgentId = thread.agentId;
    supportAgentName = agent?.name ?? null;
    agentConnected = thread.channel === "SELLER"
      ? await hasActiveSellerAgent(seller.id, thread.agentId)
      : false;
    supportAttachments = conversation.threadAttachments;
    title = thread.subject;
    status = thread.status;
    fields = [
      { label: "Ticket ID", value: thread.publicId },
      { label: "Status", value: thread.status.replaceAll("_", " ") },
      { label: "Opened", value: formattedDate(thread.createdAt) },
      { label: "Last updated", value: formattedDate(thread.updatedAt) },
      { label: "Messages", value: conversation.messages.map((message) => `${message.authorType === "ADMIN" ? message.admin?.name ?? "ILS" : message.authorType === "AGENT" ? message.agent?.name ?? "Agent" : "You"} · ${formattedDate(message.createdAt)}\n${message.body}`).join("\n\n") || "No messages yet" },
    ];
    publicPath = `/seller/records/support/${encodeURIComponent(thread.publicId)}`;
  } else {
    notFound();
  }

  const fromAgentMessages = kind === "support" && query.from === "agent" && supportChannel === "SELLER" && Boolean(supportAgentId);
  const activeSection = fromAgentMessages ? "agent" : kind === "payment" || kind === "transaction" ? "balance" : kind === "inquiry" ? "messages" : kind === "support" ? "support" : "products";
  const activeSubsection = fromAgentMessages ? "messages" : kind === "payment" || kind === "transaction" ? "history" : kind === "inquiry" ? "inquiries" : kind === "support" ? "tickets" : "all";

  return (
    <SellerShell active={activeSection} currentSubsection={activeSubsection} sellerName={seller.name} title={fromAgentMessages ? "Agent Messages" : `${kind[0].toUpperCase()}${kind.slice(1)} Details`}>
      <AdminRecordHeader recordId={recordId} recordType={kind} status={readableLabel(status)} statusClass={statusClass(status)} title={title} />
      {kind === "listing" ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-base font-bold text-slate-900">Product information</h2>
            <DetailFields fields={fields} />
            {mapPoint ? (
              <a className="mt-4 inline-flex text-sm font-semibold text-[#1768ac] hover:underline" href={`https://www.google.com/maps/search/?api=1&query=${mapPoint.latitude},${mapPoint.longitude}`} rel="noreferrer" target="_blank">
                Open product location in Google Maps
              </a>
            ) : null}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-base font-bold text-slate-900">Photos and documents</h2>
            {listingMedia.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {listingMedia.map((media) => (
                  <a className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3 hover:border-[#1768ac]" href={`/api/seller/listings/${encodeURIComponent(listingId ?? "")}/media/${encodeURIComponent(media.id)}`} key={media.id} rel="noreferrer" target="_blank">
                    {media.kind === "PHOTO" ? (
                      <Image alt={media.fileName} className="h-40 w-full rounded-lg object-cover" height={320} src={`/api/seller/listings/${encodeURIComponent(listingId ?? "")}/media/${encodeURIComponent(media.id)}`} unoptimized width={480} />
                    ) : (
                      <span className="flex h-40 items-center justify-center rounded-lg bg-white text-4xl text-[#1768ac]">PDF</span>
                    )}
                    <span className="mt-2 block truncate text-xs font-semibold text-slate-700">{media.fileName}</span>
                    <span className="mt-1 block text-[11px] text-slate-500">{media.kind === "PHOTO" ? "Product photo" : "Supporting document"} · {(media.size / 1024).toFixed(0)} KB</span>
                  </a>
                ))}
              </div>
            ) : <p className="text-sm text-slate-500">No product files have been uploaded.</p>}
          </section>
          {listingStatus === "REJECTED" ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">Review the rejection note above, update your product, and resubmit it for review.</p>
          ) : null}
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <DetailFields fields={fields} />
          {kind === "support" && supportAttachments.length ? (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h2 className="text-sm font-bold text-slate-900">Attachments</h2>
              <ul className="mt-2 divide-y divide-slate-100">
                {supportAttachments.map((attachment) => (
                  <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={attachment.id}>
                    <div className="min-w-0">
                      <p className="break-all text-sm font-medium text-slate-700">{attachment.fileName}</p>
                      <p className="text-xs text-slate-500">{attachment.mimeType} · {(attachment.size / 1024).toFixed(0)} KB</p>
                    </div>
                    <a className="rounded-lg border border-[#1768ac] px-3 py-2 text-xs font-semibold text-[#1768ac] hover:bg-blue-50" href={`/api/seller/support/attachments/${encodeURIComponent(attachment.id)}`}>Download</a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {kind === "support" && supportThreadId && supportChannel === "SELLER" && supportAgentId ? (
            <div className="mt-5">
              <SellerAgentChat
                participant="seller"
                participantId={seller.id}
                peerName={supportAgentName ?? "Assigned Agent"}
                resolved={supportStatus === "RESOLVED"}
                agentConnected={agentConnected}
                threadId={supportThreadId}
              />
            </div>
          ) : kind === "support" && supportThreadId && supportStatus !== "RESOLVED" ? (
            <SellerReplyForm threadId={supportThreadId} />
          ) : null}
        </section>
      )}
      <RecordPdfActions fields={fields} publicPath={publicPath} recordId={recordId} recordType={kind} title={title} />
      <div className="mt-5">
        <Link className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" href={kind === "support" ? "/seller/support?section=tickets" : kind === "payment" || kind === "transaction" ? "/seller/balance?section=history" : kind === "inquiry" ? "/seller/messages?section=inquiries" : "/seller/products?section=all"}>
          Back to {kind === "support" ? "support" : kind === "payment" || kind === "transaction" ? "balance" : kind === "inquiry" ? "messages" : "products"}
        </Link>
      </div>
    </SellerShell>
  );
}
