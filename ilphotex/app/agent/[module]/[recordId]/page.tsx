import Link from "next/link";
import { notFound } from "next/navigation";
import AgentRecordHeader from "@/app/admin/admin-record-header";
import RecordPdfActions from "@/app/admin/record-pdf-actions";
import AgentShell from "../../agent-shell";
import {
  AgentReplyForm,
} from "../../support-forms";
import { FollowUpCompleteButton } from "../../follow-up-controls";
import {
  agentDefaultSections,
  agentSubNavigation,
  type AgentSection,
} from "../../agent-navigation";
import { AgentDataTable } from "../../agent-ui";
import { requireApprovedAgent } from "@/lib/agent-dashboard-auth";
import { getPrisma } from "@/lib/prisma";
import {
  findMongoSupportThread,
  findMongoSupportThreads,
  getMongoSupportThreadSummaries,
  listMongoSupportMessageThreadIds,
} from "@/lib/mongo-support";
import { getSupportConversationMessages } from "@/lib/support-message-view";
import AgentListingMediaPanel, {
  type AgentListingMediaItem,
} from "../../listing-media-panel";
import AgentListingEditForm from "../../listing-edit-form";
import SellerAgentChat from "@/app/seller/support-chat";

type Props = {
  params: Promise<{ module: string; recordId: string }>;
  searchParams: Promise<{ section?: string }>;
};
type Field = { label: string; value: string };
type SellerRecordDetails = {
  seller: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    address: string;
    sellerStatus: string | null;
    kycStatus: string;
    listingCount: number;
  };
  listings: {
    id: string;
    title: string;
    listingType: string | null;
    status: string;
    price: { toString(): string } | null;
    updatedAt: Date;
  }[];
  assignmentHistory: {
    id: string;
    status: string;
    assignedAt: Date;
    endedAt: Date | null;
  }[];
  conversations: {
    id: string;
    subject: string;
    status: string;
    updatedAt: Date;
    latestMessage: string | null;
  }[];
};

const dateFormatter = new Intl.DateTimeFormat("en-RW", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Kigali",
});
const amountFormatter = new Intl.NumberFormat("en-RW", {
  maximumFractionDigits: 0,
});
const agentModules = new Set([
  "sellers",
  "listings",
  "customers",
  "deals",
  "balance",
  "messages",
  "notifications",
  "profile",
  "settings",
  "follow-ups",
]);

function formattedDate(value: Date | null | undefined) {
  return value ? dateFormatter.format(value) : "Not recorded";
}

function recordAmount(value: { toString(): string } | null | undefined) {
  return value
    ? `RWF ${amountFormatter.format(Number(value.toString()))}`
    : "Not recorded";
}

function maskedNumber(value: string | null) {
  if (!value) return "Not provided";
  return value.length > 4 ? `••••${value.slice(-4)}` : "••••";
}

async function AgentRecordPage({ params, searchParams }: Props) {
  const agent = await requireApprovedAgent();
  const [{ module, recordId }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const messageSubsection =
    agentSubNavigation.messages.find((item) => item.id === query.section)?.id ??
    agentDefaultSections.messages;
  const settingsSubsection =
    agentSubNavigation.settings.find((item) => item.id === query.section)?.id ??
    agentDefaultSections.settings;
  if (!agentModules.has(module)) notFound();

  const prisma = getPrisma();
  let title = "";
  let recordType = "";
  let recordPublicId = recordId;
  let status = "Recorded";
  let activeSection: AgentSection =
    module === "follow-ups" ? "customers" : (module as AgentSection);
  let fields: Field[] = [];
  let listingMedia: AgentListingMediaItem[] = [];
  let listingEditInitial: {
    title: string;
    category: string;
    listingType: string;
    price: string;
    location: string;
    description: string;
    latitude: number | null;
    longitude: number | null;
  } | null = null;
  let messageThread:
    | {
        id: string;
        publicId: string;
        subject: string;
        status: string;
        channel: string;
        seller: { name: string } | null;
        createdAt: Date;
        updatedAt: Date;
        messages: {
          id: string;
          authorType: string;
          body: string;
          createdAt: Date;
          agent: { name: string } | null;
          admin: { name: string } | null;
          marketplaceUser: { name: string } | null;
        }[];
        attachments: {
          id: string;
          fileName: string;
          size: number;
        }[];
      }
    | null = null;
  let followUpId: string | null = null;
  let sellerRecordDetails: SellerRecordDetails | null = null;

  if (module === "sellers") {
    const assignment = await prisma.sellerAgentAssignment.findFirst({
      where: { id: recordId, agentId: agent.id },
      select: {
        id: true,
        publicId: true,
        status: true,
        assignedAt: true,
        endedAt: true,
        seller: {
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
            sellerStatus: true,
            kycRecords: { select: { status: true }, take: 1 },
          },
        },
      },
    });
    if (!assignment) notFound();
    const sellerListingWhere = {
      sellerId: assignment.seller.id,
      ...(assignment.status === "ACTIVE"
        ? {}
        : { assignedAgentId: agent.id }),
    };
    const [sellerListings, visibleListingCount, assignmentHistory] = await Promise.all([
      prisma.listing.findMany({
        where: sellerListingWhere,
        orderBy: { updatedAt: "desc" },
        take: 50,
        select: {
          id: true,
          publicId: true,
          title: true,
          listingType: true,
          status: true,
          price: true,
          updatedAt: true,
        },
      }),
      prisma.listing.count({ where: sellerListingWhere }),
      prisma.sellerAgentAssignment.findMany({
        where: { sellerId: assignment.seller.id, agentId: agent.id },
        orderBy: { assignedAt: "desc" },
        select: { id: true, status: true, assignedAt: true, endedAt: true },
      }),
    ]);
    const [threadDocuments, agentMessageThreadIds, assignedListingIds] =
      await Promise.all([
        findMongoSupportThreads(
          { sellerId: assignment.seller.id, channel: "SELLER" },
          { limit: 10_000 },
        ),
        assignment.status === "ACTIVE"
          ? Promise.resolve([])
          : listMongoSupportMessageThreadIds({ agentId: agent.id }),
        assignment.status === "ACTIVE"
          ? Promise.resolve([])
          : prisma.listing.findMany({
              where: {
                sellerId: assignment.seller.id,
                assignedAgentId: agent.id,
              },
              select: { id: true },
            }).then((listings) => listings.map((listing) => listing.id)),
      ]);
    const agentMessageThreadIdSet = new Set(agentMessageThreadIds);
    const assignedListingIdSet = new Set(assignedListingIds);
    const sellerThreads = threadDocuments
      .filter((thread) =>
        assignment.status === "ACTIVE" ||
        thread.agentId === agent.id ||
        agentMessageThreadIdSet.has(thread.id) ||
        Boolean(thread.listingId && assignedListingIdSet.has(thread.listingId)),
      )
      .slice(0, 50);
    const sellerThreadSummaries = await getMongoSupportThreadSummaries(
      sellerThreads.map((thread) => thread.id),
    );
    const sellerThreadsWithLatest = sellerThreads.map((thread) => ({
      ...thread,
      messages: sellerThreadSummaries.has(thread.id)
        ? [{ body: sellerThreadSummaries.get(thread.id)!.latestMessage }]
        : [],
    }));
    title = assignment.seller.name;
    recordType = "Assigned seller";
    recordPublicId = assignment.publicId;
    status = assignment.status;
    const sellerAddress =
      [
        assignment.seller.village,
        assignment.seller.cell,
        assignment.seller.sector,
        assignment.seller.district,
        assignment.seller.province,
        assignment.seller.country,
      ]
        .filter(Boolean)
        .join(", ") || "Not provided";
    const kycStatus = assignment.seller.kycRecords[0]?.status ?? "Not submitted";
    fields = [
      { label: "Seller ID", value: assignment.seller.publicId },
      { label: "Full name", value: assignment.seller.name },
      { label: "Phone", value: assignment.seller.phone ?? "Not provided" },
      { label: "Email", value: assignment.seller.email ?? "Not provided" },
      { label: "Address", value: sellerAddress },
      { label: "Seller account status", value: assignment.seller.sellerStatus ?? "Not recorded" },
      { label: "KYC status", value: kycStatus },
      { label: "Total listings", value: String(visibleListingCount) },
      { label: "Assignment status", value: assignment.status },
      { label: "Assigned", value: formattedDate(assignment.assignedAt) },
      { label: "Assignment ended", value: formattedDate(assignment.endedAt) },
      {
        label: "Seller listings",
        value:
          sellerListings
            .map((listing) =>
              `${listing.title} · ${listing.status} · ${listing.listingType ?? "Type not set"} · ${recordAmount(listing.price)} · ${formattedDate(listing.updatedAt)}`,
            )
            .join("\n") || "No listings recorded",
      },
      {
        label: "Assignment history",
        value:
          assignmentHistory
            .map((item) =>
              `${item.status} · assigned ${formattedDate(item.assignedAt)} · ended ${formattedDate(item.endedAt)}`,
            )
            .join("\n") || "No assignment history",
      },
      {
        label: "Seller conversations",
        value:
          sellerThreadsWithLatest
            .map((thread) =>
              `${thread.subject} · ${thread.status} · ${formattedDate(thread.updatedAt)}\n${thread.messages[0]?.body ?? "No messages yet"}`,
            )
            .join("\n\n") || "No seller conversations recorded",
      },
    ];
    sellerRecordDetails = {
      seller: {
        id: assignment.seller.id,
        name: assignment.seller.name,
        email: assignment.seller.email,
        phone: assignment.seller.phone,
        address: sellerAddress,
        sellerStatus: assignment.seller.sellerStatus,
        kycStatus,
        listingCount: visibleListingCount,
      },
      listings: sellerListings,
      assignmentHistory,
      conversations: sellerThreadsWithLatest.map((thread) => ({
        id: thread.id,
        subject: thread.subject,
        status: thread.status,
        updatedAt: thread.updatedAt,
        latestMessage: thread.messages[0]?.body ?? null,
      })),
    };
  } else if (module === "listings") {
    const assignedSellerIds = await prisma.sellerAgentAssignment.findMany({
      where: { agentId: agent.id, status: "ACTIVE" },
      select: { sellerId: true },
    });
    const listing = await prisma.listing.findFirst({
      where: {
        id: recordId,
        OR: [
          { assignedAgentId: agent.id },
          { sellerId: { in: assignedSellerIds.map((item) => item.sellerId) } },
        ],
      },
      select: {
        id: true,
        publicId: true,
        title: true,
        description: true,
        category: true,
        listingType: true,
        price: true,
        location: true,
        latitude: true,
        longitude: true,
        imageUrls: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        seller: { select: { id: true, name: true } },
        statusHistory: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { fromStatus: true, toStatus: true, reason: true, createdAt: true },
        },
        media: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            kind: true,
            documentType: true,
            fileName: true,
            mimeType: true,
            size: true,
            createdAt: true,
          },
        },
      },
    });
    if (!listing) notFound();
    title = listing.title;
    recordType = "Listing";
    recordPublicId = listing.publicId;
    status = listing.status;
    listingEditInitial = {
      title: listing.title,
      category: listing.category ?? "OTHER",
      listingType: listing.listingType ?? "SALE",
      price: listing.price?.toString() ?? "",
      location: listing.location ?? "",
      description: listing.description ?? "",
      latitude: listing.latitude,
      longitude: listing.longitude,
    };
    listingMedia = listing.media.map((item) => ({
      ...item,
      createdAt: item.createdAt.toISOString(),
    }));
    fields = [
      { label: "Listing ID", value: listing.publicId },
      { label: "Seller", value: listing.seller?.name ?? "Agent listing" },
      { label: "Category", value: listing.category ?? "Not specified" },
      { label: "Type", value: listing.listingType ?? "Not specified" },
      { label: "Price", value: recordAmount(listing.price) },
      { label: "Location", value: listing.location ?? "Not provided" },
      {
        label: "Map coordinates",
        value:
          listing.latitude !== null && listing.longitude !== null
            ? `${listing.latitude.toFixed(6)}, ${listing.longitude.toFixed(6)}`
            : "Not pinned",
      },
      { label: "Description", value: listing.description ?? "Not provided" },
      { label: "Approval status", value: listing.status },
      {
        label: "Photos",
        value:
          [
            ...listing.imageUrls,
            ...listing.media
              .filter((item) => item.kind === "PHOTO")
              .map((item) => item.fileName),
          ].join("\n") || "No photos recorded",
      },
      {
        label: "Property documents",
        value:
          listing.media
            .filter((item) => item.kind === "DOCUMENT")
            .map((item) => `${item.fileName} · ${item.documentType ?? "Other"}`)
            .join("\n") || "No documents recorded",
      },
      { label: "Submitted", value: formattedDate(listing.createdAt) },
      { label: "Last updated", value: formattedDate(listing.updatedAt) },
      {
        label: "Review history",
        value:
          listing.statusHistory
            .map((item) => `${item.fromStatus ?? "NEW"} → ${item.toStatus}${item.reason ? `: ${item.reason}` : ""} (${formattedDate(item.createdAt)})`)
            .join("\n") || "No review updates recorded",
      },
    ];
  } else if (module === "customers") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: { id: recordId, assignedAgentId: agent.id },
      select: {
        id: true,
        publicId: true,
        guestName: true,
        guestEmail: true,
        guestPhone: true,
        message: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        customer: { select: { id: true, publicId: true, name: true, email: true, phone: true } },
        listing: { select: { id: true, publicId: true, title: true, price: true, listingType: true } },
        followUps: {
          orderBy: { dueAt: "asc" },
          select: { id: true, note: true, dueAt: true, completedAt: true },
        },
      },
    });
    if (!inquiry) notFound();
    const [customerHistory, customerThreadDocuments] = await Promise.all([
      prisma.customerInquiry.findMany({
        where: {
          assignedAgentId: agent.id,
          ...(inquiry.customer
            ? { customerId: inquiry.customer.id }
            : { id: inquiry.id }),
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          status: true,
          createdAt: true,
          listing: { select: { title: true } },
        },
      }),
      findMongoSupportThreads(
        {
          agentId: agent.id,
          $or: [
            ...(inquiry.customer ? [{ customerId: inquiry.customer.id }] : []),
            ...(inquiry.guestEmail ? [{ guestEmail: inquiry.guestEmail }] : []),
          ],
        },
        { limit: 50 },
      ),
    ]);
    const customerThreadSummaries = await getMongoSupportThreadSummaries(
      customerThreadDocuments.map((thread) => thread.id),
    );
    const customerThreads = customerThreadDocuments.map((thread) => ({
      ...thread,
      messages: customerThreadSummaries.has(thread.id)
        ? [{ body: customerThreadSummaries.get(thread.id)!.latestMessage }]
        : [],
    }));
    title = inquiry.customer?.name ?? inquiry.guestName ?? "Guest customer";
    recordType = "Customer inquiry";
    recordPublicId = inquiry.publicId;
    status = inquiry.status;
    fields = [
      { label: "Inquiry ID", value: inquiry.publicId },
      { label: "Customer", value: title },
      { label: "Phone", value: inquiry.customer?.phone ?? inquiry.guestPhone ?? "Not provided" },
      { label: "Email", value: inquiry.customer?.email ?? inquiry.guestEmail ?? "Not provided" },
      { label: "Interested listing", value: inquiry.listing?.title ?? "Not specified" },
      { label: "Listing type", value: inquiry.listing?.listingType ?? "Not specified" },
      { label: "Listed price", value: recordAmount(inquiry.listing?.price) },
      { label: "Inquiry status", value: inquiry.status },
      { label: "Customer message", value: inquiry.message },
      { label: "Received", value: formattedDate(inquiry.createdAt) },
      {
        label: "Customer inquiry history",
        value:
          customerHistory
            .map((item) =>
              `${formattedDate(item.createdAt)} · ${item.listing?.title ?? "General inquiry"} · ${item.status}`,
            )
            .join("\n") || "No previous inquiries",
      },
      {
        label: "Customer conversations",
        value:
          customerThreads
            .map((thread) =>
              `${thread.subject} · ${thread.status} · ${formattedDate(thread.updatedAt)}\n${thread.messages[0]?.body ?? "No messages yet"}`,
            )
            .join("\n\n") || "No customer conversations recorded",
      },
      {
        label: "Follow-up reminders",
        value:
          inquiry.followUps
            .map((item) => `${formattedDate(item.dueAt)} — ${item.note}${item.completedAt ? " (completed)" : ""}`)
            .join("\n") || "No reminders scheduled",
      },
    ];
  } else if (module === "deals") {
    const deal = await prisma.propertyTransaction.findFirst({
      where: { id: recordId, agentId: agent.id },
      select: {
        id: true,
        publicId: true,
        transactionType: true,
        amount: true,
        platformFeeRate: true,
        platformFee: true,
        status: true,
        completionNotes: true,
        createdAt: true,
        completedAt: true,
        listing: { select: { id: true, publicId: true, title: true } },
        customer: { select: { name: true, phone: true, email: true } },
        commission: { select: { amount: true, rate: true, status: true } },
      },
    });
    if (!deal) notFound();
    title = deal.listing.title;
    recordType = "Deal";
    recordPublicId = deal.publicId;
    status = deal.status;
    fields = [
      { label: "Transaction ID", value: deal.publicId },
      { label: "Listing", value: deal.listing.title },
      { label: "Listing ID", value: deal.listing.publicId },
      { label: "Customer", value: deal.customer?.name ?? "Not recorded" },
      { label: "Customer phone", value: deal.customer?.phone ?? "Not provided" },
      { label: "Customer email", value: deal.customer?.email ?? "Not provided" },
      { label: "Deal type", value: deal.transactionType },
      { label: "Amount", value: recordAmount(deal.amount) },
      { label: "Platform fee rate", value: `${Number(deal.platformFeeRate)}%` },
      { label: "Platform fee", value: recordAmount(deal.platformFee) },
      { label: "Status", value: deal.status },
      { label: "Completion notes", value: deal.completionNotes ?? "Not provided" },
      {
        label: "Commission",
        value: deal.commission
          ? `${recordAmount(deal.commission.amount)} · ${Number(deal.commission.rate)}% · ${deal.commission.status}`
          : "Not calculated",
      },
      { label: "Created", value: formattedDate(deal.createdAt) },
      { label: "Completed", value: formattedDate(deal.completedAt) },
    ];
  } else if (module === "balance") {
    const [commission, payment] = await Promise.all([
      prisma.agentCommission.findFirst({
        where: { id: recordId, agentId: agent.id },
        select: {
          id: true,
          publicId: true,
          amount: true,
          rate: true,
          basis: true,
          status: true,
          paymentNote: true,
          paidAt: true,
          createdAt: true,
          transaction: {
            select: {
              id: true,
              publicId: true,
              transactionType: true,
              amount: true,
              listing: { select: { title: true } },
            },
          },
        },
      }),
      prisma.payment.findFirst({
        where: {
          id: recordId,
          transaction: { is: { agentId: agent.id } },
        },
        select: {
          id: true,
          publicId: true,
          amount: true,
          currency: true,
          purpose: true,
          method: true,
          status: true,
          reference: true,
          notes: true,
          paidAt: true,
          createdAt: true,
          payer: { select: { name: true } },
          transaction: {
            select: {
              id: true,
              publicId: true,
              transactionType: true,
              listing: { select: { title: true } },
            },
          },
        },
      }),
    ]);
    if (commission) {
      title = commission.transaction.listing.title;
      recordType = "Commission";
      recordPublicId = commission.publicId;
      status = commission.status;
      fields = [
        { label: "Commission ID", value: commission.publicId },
        { label: "Deal", value: commission.transaction.listing.title },
        { label: "Transaction ID", value: commission.transaction.publicId },
        { label: "Deal type", value: commission.transaction.transactionType },
        { label: "Transaction amount", value: recordAmount(commission.transaction.amount) },
        { label: "Commission basis", value: commission.basis },
        { label: "Commission rate", value: `${Number(commission.rate)}%` },
        { label: "Commission amount", value: recordAmount(commission.amount) },
        { label: "Status", value: commission.status },
        { label: "Payment reference", value: commission.paymentNote ?? "Not provided" },
        { label: "Created", value: formattedDate(commission.createdAt) },
        { label: "Paid", value: formattedDate(commission.paidAt) },
      ];
    } else if (payment?.transaction) {
      title = payment.transaction.listing.title;
      recordType = "Payment record";
      recordPublicId = payment.publicId;
      status = payment.status;
      fields = [
        { label: "Payment ID", value: payment.publicId },
        { label: "Listing", value: payment.transaction.listing.title },
        { label: "Transaction ID", value: payment.transaction.publicId },
        { label: "Customer", value: payment.payer?.name ?? "Not recorded" },
        { label: "Deal type", value: payment.transaction.transactionType },
        { label: "Purpose", value: payment.purpose.replaceAll("_", " ") },
        { label: "Amount", value: `${payment.currency} ${amountFormatter.format(Number(payment.amount))}` },
        { label: "Method", value: payment.method.replaceAll("_", " ") },
        { label: "Status", value: payment.status },
        { label: "Reference", value: payment.reference ?? "Not provided" },
        { label: "Notes", value: payment.notes ?? "Not provided" },
        { label: "Recorded", value: formattedDate(payment.createdAt) },
        { label: "Paid", value: formattedDate(payment.paidAt) },
      ];
    } else {
      notFound();
    }
  } else if (module === "messages") {
    const [assignedSellers, assignedListings, agentMessageThreadIds, thread] =
      await Promise.all([
        prisma.sellerAgentAssignment.findMany({
          where: { agentId: agent.id, status: "ACTIVE" },
          select: { sellerId: true },
        }),
        prisma.listing.findMany({
          where: { assignedAgentId: agent.id },
          select: { id: true },
        }),
        listMongoSupportMessageThreadIds({ agentId: agent.id }),
        findMongoSupportThread(recordId),
      ]);
    const isAssignedSeller = Boolean(
      thread?.sellerId &&
      assignedSellers.some((assignment) => assignment.sellerId === thread.sellerId),
    );
    const isAssignedListing = Boolean(
      thread?.listingId &&
      assignedListings.some((listing) => listing.id === thread.listingId),
    );
    if (
      !thread ||
      (thread.agentId !== agent.id &&
        !isAssignedSeller &&
        !isAssignedListing &&
        !agentMessageThreadIds.includes(thread.id))
    ) {
      notFound();
    }
    const [conversation, seller] = await Promise.all([
      getSupportConversationMessages(thread.id, 10_000),
      thread.sellerId
        ? prisma.marketplaceUser.findUnique({
            where: { id: thread.sellerId },
            select: { name: true },
          })
        : Promise.resolve(null),
    ]);
    messageThread = {
      id: thread.id,
      publicId: thread.publicId,
      subject: thread.subject,
      status: thread.status,
      channel: thread.channel,
      seller,
      createdAt: thread.createdAt,
      updatedAt: thread.updatedAt,
      messages: conversation.messages,
      attachments: conversation.threadAttachments,
    };
    title = messageThread.subject;
    recordType = "Support conversation";
    recordPublicId = messageThread.publicId;
    status = messageThread.status;
    fields = [
      { label: "Conversation ID", value: messageThread.publicId },
      { label: "Channel", value: messageThread.channel },
      { label: "Status", value: messageThread.status },
      {
        label: "Attachments",
        value:
          messageThread.attachments.map((attachment) => attachment.fileName).join("\n") ||
          "No files attached",
      },
      { label: "Opened", value: formattedDate(messageThread.createdAt) },
      { label: "Last updated", value: formattedDate(messageThread.updatedAt) },
      {
        label: "Conversation",
        value: messageThread.messages
          .map((item) => `${item.authorType} · ${formattedDate(item.createdAt)}\n${item.body}`)
          .join("\n\n") || "No messages yet",
      },
    ];
  } else if (module === "follow-ups") {
    const followUp = await prisma.agentFollowUp.findFirst({
      where: { id: recordId, agentId: agent.id },
      select: {
        id: true,
        publicId: true,
        note: true,
        dueAt: true,
        completedAt: true,
        createdAt: true,
        sellerAssignment: { select: { id: true, seller: { select: { name: true } } } },
        customerInquiry: {
          select: {
            id: true,
            guestName: true,
            customer: { select: { name: true } },
            listing: { select: { title: true } },
          },
        },
      },
    });
    if (!followUp) notFound();
    followUpId = followUp.id;
    activeSection = followUp.sellerAssignment ? "sellers" : "customers";
    title =
      followUp.sellerAssignment?.seller.name ??
      followUp.customerInquiry?.customer?.name ??
      followUp.customerInquiry?.guestName ??
      "Follow-up reminder";
    recordType = "Follow-up reminder";
    recordPublicId = followUp.publicId;
    status = followUp.completedAt
      ? "Completed"
      : followUp.dueAt < new Date()
        ? "Overdue"
        : "Upcoming";
    fields = [
      { label: "Reminder ID", value: followUp.publicId },
      { label: "Seller / customer", value: title },
      { label: "Related listing", value: followUp.customerInquiry?.listing?.title ?? "Not specified" },
      { label: "Reminder", value: followUp.note },
      { label: "Due", value: formattedDate(followUp.dueAt) },
      { label: "Status", value: status },
      { label: "Created", value: formattedDate(followUp.createdAt) },
      { label: "Completed", value: formattedDate(followUp.completedAt) },
    ];
  } else if (module === "profile") {
    if (recordId === agent.id) {
      const profile = await prisma.agent.findUnique({
        where: { id: agent.id },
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
          referralSource: true,
          profilePhotoUrl: true,
          status: true,
          createdAt: true,
          kycRecords: {
            select: {
              status: true,
              legalName: true,
              documentType: true,
              documentNumber: true,
              country: true,
              submittedAt: true,
            },
            take: 1,
          },
        },
      });
      if (!profile) notFound();
      title = profile.name;
      recordType = "Agent profile";
      recordPublicId = profile.publicId;
      status = profile.status;
      fields = [
        { label: "Agent ID", value: profile.publicId },
        { label: "Full name", value: profile.name },
        { label: "Email", value: profile.email ?? "Not provided" },
        { label: "Phone", value: profile.phone ?? "Not provided" },
        { label: "Address", value: [profile.village, profile.cell, profile.sector, profile.district, profile.province, profile.country].filter(Boolean).join(", ") || "Not provided" },
        { label: "Registration source", value: profile.referralSource ?? "Not recorded" },
        { label: "Account status", value: profile.status },
        { label: "Registered", value: formattedDate(profile.createdAt) },
        { label: "Profile photo", value: profile.profilePhotoUrl ? "Uploaded" : "Not set" },
        { label: "KYC status", value: profile.kycRecords[0]?.status ?? "Not submitted" },
        { label: "Verified legal name", value: profile.kycRecords[0]?.legalName ?? "Not provided" },
        { label: "KYC document type", value: profile.kycRecords[0]?.documentType ?? "Not provided" },
        { label: "KYC document number", value: maskedNumber(profile.kycRecords[0]?.documentNumber ?? null) },
        { label: "KYC country", value: profile.kycRecords[0]?.country ?? "Not provided" },
      ];
    } else {
      const kyc = await prisma.kycRecord.findFirst({
        where: { id: recordId, agentId: agent.id },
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
          documents: { select: { fileName: true, size: true, createdAt: true } },
        },
      });
      if (!kyc) notFound();
      title = kyc.legalName ?? agent.name;
      recordType = "KYC information";
      recordPublicId = kyc.publicId;
      status = kyc.status;
      fields = [
        { label: "KYC record ID", value: kyc.publicId },
        { label: "Legal name", value: kyc.legalName ?? agent.name },
        { label: "Status", value: kyc.status },
        { label: "Document type", value: kyc.documentType ?? "Not provided" },
        { label: "Document number", value: maskedNumber(kyc.documentNumber) },
        { label: "Country", value: kyc.country ?? "Not provided" },
        { label: "Submitted", value: formattedDate(kyc.submittedAt) },
        { label: "Reviewed", value: formattedDate(kyc.reviewedAt) },
        { label: "Review notes", value: kyc.reviewerNotes ?? "No notes" },
        { label: "Documents", value: kyc.documents.map((item) => `${item.fileName} · ${Math.ceil(item.size / 1024)} KB · ${formattedDate(item.createdAt)}`).join("\n") || "No files submitted" },
      ];
    }
  } else if (module === "settings") {
    if (recordId === agent.id) {
      const profile = await prisma.agent.findUnique({
        where: { id: agent.id },
        select: {
          id: true,
          publicId: true,
          name: true,
          email: true,
          phone: true,
          country: true,
          province: true,
          district: true,
          notificationPreferences: true,
        },
      });
      if (!profile) notFound();
      title = "Account settings";
      recordType = "Account settings";
      recordPublicId = profile.publicId;
      fields = [
        { label: "Agent ID", value: profile.publicId },
        { label: "Full name", value: profile.name },
        { label: "Email", value: profile.email ?? "Not provided" },
        { label: "Phone", value: profile.phone ?? "Not provided" },
        { label: "Location", value: [profile.district, profile.province, profile.country].filter(Boolean).join(", ") || "Not provided" },
        { label: "Notification preferences", value: profile.notificationPreferences ? "Customized" : "Defaults enabled" },
      ];
    } else {
      const session = await prisma.agentSession.findFirst({
        where: { id: recordId, agentId: agent.id },
        select: { id: true, publicId: true, createdAt: true, expiresAt: true },
      });
      if (!session) notFound();
      title = "Agent login session";
      recordType = "Login session";
      recordPublicId = session.publicId;
      status = session.expiresAt > new Date() ? "Active" : "Expired";
      fields = [
        { label: "Session ID", value: session.publicId },
        { label: "Status", value: status },
        { label: "Signed in", value: formattedDate(session.createdAt) },
        { label: "Expires", value: formattedDate(session.expiresAt) },
      ];
    }
  } else {
    notFound();
  }

  const followUpSubsection =
    activeSection === "sellers" ? "seller-follow-ups" : "customer-follow-ups";
  const backHref =
    module === "follow-ups"
      ? `/agent/${activeSection}?section=${followUpSubsection}`
      : module === "listings"
        ? "/agent/listings?section=my-listings"
        : module === "deals"
          ? "/agent/deals?section=deal-history"
          : module === "customers"
            ? "/agent/customers?section=customer-history"
            : module === "messages"
              ? `/agent/messages?section=${messageSubsection}`
              : module === "settings"
                ? `/agent/settings?section=${settingsSubsection}`
            : module === "balance"
              ? recordType === "Payment record"
                ? "/agent/balance?section=payment-records"
                : "/agent/balance?section=commission-history"
            : `/agent/${module}`;
  const currentSubsection =
    module === "follow-ups"
      ? followUpSubsection
      : module === "listings"
        ? "my-listings"
        : module === "deals"
          ? "deal-history"
          : module === "customers"
            ? "customer-history"
            : module === "messages"
              ? messageSubsection
              : module === "settings"
                ? settingsSubsection
            : module === "balance"
              ? recordType === "Payment record"
                ? "payment-records"
                : "commission-history"
            : agentDefaultSections[module as AgentSection];

  return (
    <AgentShell
      active={activeSection}
      agentName={agent.name}
      currentSubsection={currentSubsection}
      title={`${recordType} Record`}
    >
      <div className="mx-auto max-w-5xl">
        <Link
          className="inline-flex rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          href={backHref}
        >
          Back to {recordType.toLowerCase()}s
        </Link>
        <AgentRecordHeader
          recordId={recordPublicId}
          recordType={recordType}
          status={status}
          statusClass="bg-blue-50 text-blue-800"
          title={title}
        />
        {sellerRecordDetails ? (
          <>
            <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-base font-bold text-slate-900">Seller profile</h2>
              <dl className="mt-4 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {[
                  ["Seller ID", sellerRecordDetails.seller.id],
                  ["Full name", sellerRecordDetails.seller.name],
                  ["Phone", sellerRecordDetails.seller.phone ?? "Not provided"],
                  ["Email", sellerRecordDetails.seller.email ?? "Not provided"],
                  ["Location", sellerRecordDetails.seller.address],
                  ["Seller status", sellerRecordDetails.seller.sellerStatus ?? "Not recorded"],
                  ["KYC status", sellerRecordDetails.seller.kycStatus],
                  ["Listings available to you", String(sellerRecordDetails.seller.listingCount)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-800">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>

            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Seller listings</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    The 50 most recently updated listings available to this assignment.
                  </p>
                </div>
                <Link
                  className="text-sm font-semibold text-[#1768ac] hover:underline"
                  href="/agent/sellers?section=seller-listings"
                >
                  Browse all seller listings
                </Link>
              </div>
              <AgentDataTable
                columns={["Status", "Type", "Price", "Updated"]}
                rows={sellerRecordDetails.listings.map((listing) => ({
                  id: listing.id,
                  href: `/agent/listings/${encodeURIComponent(listing.id)}`,
                  name: listing.title,
                  values: [
                    listing.status.replaceAll("_", " "),
                    listing.listingType?.replaceAll("_", " ") ?? "Not specified",
                    recordAmount(listing.price),
                    formattedDate(listing.updatedAt),
                  ],
                }))}
              />
            </section>

            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Seller conversations</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Recent conversations related to this seller.
                  </p>
                </div>
                <Link
                  className="text-sm font-semibold text-[#1768ac] hover:underline"
                  href="/agent/sellers?section=seller-messages"
                >
                  Browse seller messages
                </Link>
              </div>
              <AgentDataTable
                columns={["Status", "Latest message", "Updated"]}
                rows={sellerRecordDetails.conversations.map((conversation) => ({
                  id: conversation.id,
                  href: `/agent/messages/${encodeURIComponent(conversation.id)}`,
                  name: conversation.subject,
                  values: [
                    conversation.status.replaceAll("_", " "),
                    conversation.latestMessage ?? "No messages yet",
                    formattedDate(conversation.updatedAt),
                  ],
                }))}
              />
            </section>

            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">Assignment history</h2>
              {sellerRecordDetails.assignmentHistory.length ? (
                <ol className="mt-4 divide-y divide-slate-100">
                  {sellerRecordDetails.assignmentHistory.map((assignment) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      key={assignment.id}
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-800">
                          {assignment.status === "ACTIVE" ? "Current assignment" : "Previous assignment"}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Assigned {formattedDate(assignment.assignedAt)}
                          {assignment.endedAt
                            ? ` · Ended ${formattedDate(assignment.endedAt)}`
                            : ""}
                        </span>
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          assignment.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {assignment.status}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No assignment history is available.
                </p>
              )}
            </section>
          </>
        ) : (
          <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              {fields.map((field) => (
                <div
                  className={field.value.includes("\n") ? "sm:col-span-2" : ""}
                  key={field.label}
                >
                  <dt className="text-xs font-medium text-slate-500">{field.label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold text-slate-800">
                    {field.value}
                  </dd>
                </div>
              ))}
            </dl>
          </article>
        )}
        {module === "listings" ? (
          <AgentListingMediaPanel
            listingId={recordId}
            media={listingMedia}
            status={status}
          />
        ) : null}
        {module === "listings" &&
        listingEditInitial &&
        (status === "PENDING" || status === "REJECTED") ? (
          <AgentListingEditForm
            initial={listingEditInitial}
            listingId={recordId}
          />
        ) : null}
        {messageThread ? (
          messageThread.channel === "SELLER" ? (
            <section className="mt-5">
              <SellerAgentChat
                participant="agent"
                participantId={agent.id}
                peerName={messageThread.seller?.name ?? "Seller"}
                resolved={messageThread.status === "RESOLVED"}
                threadId={messageThread.id}
              />
            </section>
          ) : (
            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">Conversation history</h2>
              <ol className="mt-4 space-y-3">
                {messageThread.messages.map((message) => (
                  <li className="rounded-xl bg-slate-50 p-3" key={message.id}>
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {message.agent?.name ?? message.admin?.name ?? message.marketplaceUser?.name ?? message.authorType}
                      </span>
                      <time className="text-xs text-slate-500">
                        {formattedDate(message.createdAt)}
                      </time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">
                      {message.body}
                    </p>
                  </li>
                ))}
              </ol>
              {messageThread.attachments.length ? (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-bold text-slate-800">Attachments</h3>
                  <ul className="mt-2 space-y-2">
                    {messageThread.attachments.map((attachment) => (
                      <li
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                        key={attachment.id}
                      >
                        <span className="min-w-0 break-all text-slate-700">
                          {attachment.fileName}
                          <span className="ml-2 text-xs text-slate-500">
                            {Math.ceil(attachment.size / 1024)} KB
                          </span>
                        </span>
                        <Link
                          className="shrink-0 font-semibold text-[#1768ac] hover:underline"
                          href={`/api/agent/support/attachments/${encodeURIComponent(attachment.id)}`}
                        >
                          Download
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <AgentReplyForm threadId={messageThread.id} />
            </section>
          )
        ) : null}
        {followUpId && status !== "Completed" ? (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <FollowUpCompleteButton followUpId={followUpId} />
          </section>
        ) : null}
        <RecordPdfActions
          fields={fields}
          publicPath={`/agent/${module}/${encodeURIComponent(recordId)}`}
          recordId={recordPublicId}
          recordType={recordType}
          title={title}
        />
      </div>
    </AgentShell>
  );
}

export default AgentRecordPage;
