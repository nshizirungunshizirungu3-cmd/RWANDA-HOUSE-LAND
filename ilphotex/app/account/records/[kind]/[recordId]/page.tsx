import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import RecordPdfActions from "@/app/admin/record-pdf-actions";
import { getSignedInCustomer } from "@/lib/customer-support-auth";
import { findMongoSupportThreads, listMongoSupportMessages } from "@/lib/mongo-support";
import { getPrisma } from "@/lib/prisma";

type Props = {
  params: Promise<{ kind: string; recordId: string }>;
};

function formatDate(value: Date | null) {
  if (!value) return "Not recorded";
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-slate-100 py-3 last:border-0">
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{value || "Not recorded"}</dd>
    </div>
  );
}

function CustomerOverviewRecord({
  siteName,
  kind,
  recordType,
  recordId,
  routeId,
  title,
  fields,
  backHref,
}: {
  siteName: string;
  kind: string;
  recordType: string;
  recordId: string;
  routeId?: string;
  title: string;
  fields: { label: string; value: string }[];
  backHref: string;
}) {
  return (
    <main className="min-h-screen bg-[#f7f9fc] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl">
        <Link className="text-sm font-semibold text-sky-800 hover:underline" href={backHref}>
          Back to Customer Overview
        </Link>
        <header className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-r from-[#092f57] to-[#1768ac] p-5 text-white shadow-md sm:p-6">
          <Image
            alt={`${siteName} logo`}
            className="size-14 rounded-xl bg-white object-contain p-1"
            height={56}
            src="/ils-rwanda-logo.png"
            width={56}
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-100">
              {siteName} · {recordType}
            </p>
            <h1 className="mt-1 break-words text-xl font-bold sm:text-2xl">{title}</h1>
            <p className="mt-1 text-xs text-blue-100">ID: {recordId}</p>
          </div>
        </header>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-base font-bold text-slate-900">{recordType} details</h2>
          <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {fields.map((field) => <DetailField key={field.label} {...field} />)}
          </dl>
        </section>
        <RecordPdfActions
          fields={fields}
          publicPath={`/account/records/${encodeURIComponent(kind)}/${encodeURIComponent(routeId ?? recordId)}`}
          recordId={recordId}
          recordType={recordType}
          shareFallback="download"
          title={title}
        />
      </div>
    </main>
  );
}

async function getSiteName() {
  const setting = await getPrisma().systemSetting.findUnique({
    where: { key: "ils_name" },
    select: { value: true },
  });
  return setting?.value.trim() || "ILS Rwanda House Land";
}

export default async function CustomerRecordPage({ params }: Props) {
  const customer = await getSignedInCustomer();
  if (!customer) redirect("/admin/login");
  const { kind, recordId } = await params;
  const prisma = getPrisma();
  const siteName = await getSiteName();

  if (kind === "inquiry") {
    const inquiry = await prisma.customerInquiry.findFirst({
      where: { publicId: recordId, customerId: customer.id },
      select: {
        publicId: true,
        message: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        assignedAgent: { select: { name: true, publicId: true } },
        listing: {
          select: {
            id: true,
            publicId: true,
            title: true,
            category: true,
            listingType: true,
            price: true,
            location: true,
          },
        },
      },
    });
    if (!inquiry) notFound();

    const title = inquiry.listing?.title ?? "General ILS Inquiry";
    const fields = [
      { label: "Inquiry ID", value: inquiry.publicId },
      { label: "Listing", value: title },
      { label: "Category", value: inquiry.listing?.category ? humanize(inquiry.listing.category) : "General inquiry" },
      { label: "Listing type", value: inquiry.listing?.listingType ? humanize(inquiry.listing.listingType) : "Not applicable" },
      { label: "Price", value: inquiry.listing?.price ? formatMoney(inquiry.listing.price) : "Not recorded" },
      { label: "Location", value: inquiry.listing?.location ?? "Not recorded" },
      { label: "Assigned Agent", value: inquiry.assignedAgent?.name ?? "Awaiting assignment" },
      { label: "Status", value: humanize(inquiry.status) },
      { label: "Inquiry date", value: formatDate(inquiry.createdAt) },
      { label: "Last updated", value: formatDate(inquiry.updatedAt) },
      { label: "Your message", value: inquiry.message },
    ];

    return (
      <main className="min-h-screen bg-[#f7f9fc] px-4 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto max-w-4xl">
          <Link className="text-sm font-semibold text-sky-800 hover:underline" href="/account?section=inquiries">Back to My Inquiries</Link>
          <header className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-r from-[#092f57] to-[#1768ac] p-5 text-white shadow-md sm:p-6">
            <Image alt={`${siteName} logo`} className="size-14 rounded-xl bg-white object-contain p-1" height={56} src="/ils-rwanda-logo.png" width={56} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-100">{siteName} · Customer Inquiry</p>
              <h1 className="mt-1 break-words text-xl font-bold sm:text-2xl">{title}</h1>
              <p className="mt-1 text-xs text-blue-100">ID: {inquiry.publicId}</p>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">{humanize(inquiry.status)}</span>
          </header>
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-base font-bold text-slate-900">Inquiry details</h2>
            <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {fields.map((field) => <DetailField key={field.label} {...field} />)}
            </dl>
            {inquiry.listing ? (
              <Link className="mt-5 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={`/property/${encodeURIComponent(inquiry.listing.id)}`}>Open listing</Link>
            ) : null}
            <Link className="ml-2 mt-5 inline-flex rounded-lg border border-sky-200 px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-50" href="/account/messages">View conversation history</Link>
          </section>
          <RecordPdfActions
            fields={fields}
            publicPath={`/account/records/inquiry/${encodeURIComponent(inquiry.publicId)}`}
            recordId={inquiry.publicId}
            recordType="Customer Inquiry"
            shareFallback="download"
            title={title}
          />
        </div>
      </main>
    );
  }

  if (kind === "transaction") {
    const transaction = await prisma.propertyTransaction.findFirst({
      where: { publicId: recordId, customerId: customer.id },
      select: {
        publicId: true,
        transactionType: true,
        amount: true,
        status: true,
        completionNotes: true,
        createdAt: true,
        completedAt: true,
        listing: {
          select: {
            id: true,
            publicId: true,
            title: true,
            category: true,
            location: true,
            listingType: true,
            rentalPeriod: true,
            availableFrom: true,
            availableUntil: true,
          },
        },
        seller: { select: { name: true, publicId: true } },
        agent: { select: { name: true, publicId: true } },
      },
    });
    if (!transaction) notFound();

    const typeLabel = transaction.transactionType === "SALE" ? "Purchase" : "Rental";
    const fields = [
      { label: `${typeLabel} ID`, value: transaction.publicId },
      { label: "Listing", value: transaction.listing.title },
      { label: "Listing category", value: transaction.listing.category ? humanize(transaction.listing.category) : "Not recorded" },
      { label: "Location", value: transaction.listing.location ?? "Not recorded" },
      { label: "Rental period", value: transaction.transactionType === "RENT" && transaction.listing.rentalPeriod ? humanize(transaction.listing.rentalPeriod) : "Not applicable" },
      { label: "Availability starts", value: transaction.transactionType === "RENT" ? formatDate(transaction.listing.availableFrom) : "Not applicable" },
      { label: "Availability ends", value: transaction.transactionType === "RENT" ? formatDate(transaction.listing.availableUntil) : "Not applicable" },
      { label: "Seller", value: transaction.seller?.name ?? "Not recorded" },
      { label: "Agent", value: transaction.agent?.name ?? "Not recorded" },
      { label: `${typeLabel} amount`, value: formatMoney(transaction.amount) },
      { label: "Transaction status", value: humanize(transaction.status) },
      { label: "Transaction date", value: formatDate(transaction.createdAt) },
      { label: "Completed date", value: formatDate(transaction.completedAt) },
      { label: "Completion notes", value: transaction.completionNotes ?? "Not recorded" },
    ];

    return (
      <main className="min-h-screen bg-[#f7f9fc] px-4 py-6 sm:px-6 sm:py-10">
        <div className="mx-auto max-w-4xl">
          <Link className="text-sm font-semibold text-sky-800 hover:underline" href="/account?section=completed-deals">Back to Purchases & Rentals</Link>
          <header className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-r from-[#092f57] to-[#1768ac] p-5 text-white shadow-md sm:p-6">
            <Image alt={`${siteName} logo`} className="size-14 rounded-xl bg-white object-contain p-1" height={56} src="/ils-rwanda-logo.png" width={56} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-100">{siteName} · {typeLabel} Record</p>
              <h1 className="mt-1 break-words text-xl font-bold sm:text-2xl">{transaction.listing.title}</h1>
              <p className="mt-1 text-xs text-blue-100">ID: {transaction.publicId}</p>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">{humanize(transaction.status)}</span>
          </header>
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-base font-bold text-slate-900">{typeLabel} details</h2>
            <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {fields.map((field) => <DetailField key={field.label} {...field} />)}
            </dl>
            <Link className="mt-5 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" href={`/property/${encodeURIComponent(transaction.listing.id)}`}>Open listing</Link>
          </section>
          <RecordPdfActions
            fields={fields}
            publicPath={`/account/records/transaction/${encodeURIComponent(transaction.publicId)}`}
            recordId={transaction.publicId}
            recordType={typeLabel}
            shareFallback="download"
            title={transaction.listing.title}
          />
        </div>
      </main>
    );
  }

  if (kind === "listing") {
    const listing = await prisma.listing.findFirst({
      where: { publicId: recordId, status: "APPROVED" },
      select: {
        publicId: true,
        title: true,
        description: true,
        category: true,
        listingType: true,
        rentalPeriod: true,
        availableFrom: true,
        availableUntil: true,
        categoryDetails: true,
        landUpi: true,
        price: true,
        location: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!listing) notFound();

    const fields = [
      { label: "Listing ID", value: listing.publicId },
      { label: "Category", value: listing.category ? humanize(listing.category) : "Not recorded" },
      { label: "Listing type", value: listing.listingType ? humanize(listing.listingType) : "Not recorded" },
      { label: "Rental period", value: listing.rentalPeriod ? humanize(listing.rentalPeriod) : "Not applicable" },
      { label: "Price", value: listing.price ? formatMoney(listing.price) : "Contact for price" },
      { label: "Location", value: listing.location ?? "Not recorded" },
      { label: "Availability starts", value: formatDate(listing.availableFrom) },
      { label: "Availability ends", value: formatDate(listing.availableUntil) },
      { label: "Property details", value: listing.categoryDetails ?? "Not provided" },
      { label: "Land UPI", value: listing.landUpi ?? "Not applicable" },
      { label: "Description", value: listing.description ?? "Not provided" },
      { label: "Listing status", value: humanize(listing.status) },
      { label: "Published", value: formatDate(listing.createdAt) },
      { label: "Last updated", value: formatDate(listing.updatedAt) },
    ];

    return (
      <CustomerOverviewRecord
        backHref="/account?section=browse-overview"
        fields={fields}
        kind={kind}
        recordId={listing.publicId}
        recordType="Approved Listing"
        siteName={siteName}
        title={listing.title}
      />
    );
  }

  if (kind === "conversation") {
    const [thread] = await findMongoSupportThreads(
      { publicId: recordId, customerId: customer.id, channel: "CUSTOMER" },
      { limit: 1 },
    );
    if (!thread) notFound();
    const [listing, messages] = await Promise.all([
      thread.listingId
        ? prisma.listing.findUnique({
            where: { id: thread.listingId },
            select: { title: true, publicId: true },
          })
        : Promise.resolve(null),
      listMongoSupportMessages(thread.id, 10_000),
    ]);

    const conversation = messages
      .map((message) => `${humanize(message.authorType)} · ${formatDate(message.createdAt)}\n${message.body}`)
      .join("\n\n");
    const fields = [
      { label: "Conversation ID", value: thread.publicId },
      { label: "Subject", value: thread.subject },
      { label: "Status", value: humanize(thread.status) },
      { label: "Related listing", value: listing?.title ?? "Not linked to a listing" },
      { label: "Related listing ID", value: listing?.publicId ?? "Not applicable" },
      { label: "Started", value: formatDate(thread.createdAt) },
      { label: "Last updated", value: formatDate(thread.updatedAt) },
      { label: "Conversation history", value: conversation || "No messages have been recorded." },
    ];

    return (
      <CustomerOverviewRecord
        backHref="/account?section=messages-overview"
        fields={fields}
        kind={kind}
        recordId={thread.publicId}
        recordType="Support Conversation"
        siteName={siteName}
        title={thread.subject}
      />
    );
  }

  if (kind === "profile") {
    const profile = await prisma.marketplaceUser.findUnique({
      where: { id: customer.id },
      select: {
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
      },
    });
    if (!profile || recordId !== "overview") notFound();
    const kyc = await prisma.kycRecord.findUnique({
      where: { marketplaceUserId: customer.id },
      select: {
        status: true,
        legalName: true,
        documentType: true,
        country: true,
        submittedAt: true,
        reviewedAt: true,
        documents: {
          orderBy: { createdAt: "desc" },
          select: { fileName: true, size: true },
        },
      },
    });
    const fields = [
      { label: "Customer ID", value: profile.publicId },
      { label: "Full name", value: profile.name },
      { label: "Email", value: profile.email ?? "Not provided" },
      { label: "Phone", value: profile.phone ?? "Not provided" },
      { label: "Country", value: profile.country ?? "Not provided" },
      { label: "Province", value: profile.province ?? "Not provided" },
      { label: "District", value: profile.district ?? "Not provided" },
      { label: "Sector", value: profile.sector ?? "Not provided" },
      { label: "Cell", value: profile.cell ?? "Not provided" },
      { label: "Village", value: profile.village ?? "Not provided" },
      { label: "Account status", value: profile.isActive ? "Active" : "Inactive" },
      { label: "Account created", value: formatDate(profile.createdAt) },
      { label: "Last profile update", value: formatDate(profile.updatedAt) },
      { label: "Identity verification", value: kyc ? humanize(kyc.status) : "Not started" },
      { label: "Verified legal name", value: kyc?.legalName ?? "Not recorded" },
      { label: "Identity document type", value: kyc?.documentType ? humanize(kyc.documentType) : "Not recorded" },
      { label: "Identity country", value: kyc?.country ?? "Not recorded" },
      { label: "Verification submitted", value: formatDate(kyc?.submittedAt ?? null) },
      { label: "Verification reviewed", value: formatDate(kyc?.reviewedAt ?? null) },
      {
        label: "Identity documents",
        value: kyc?.documents.length
          ? kyc.documents.map((document) => `${document.fileName} (${(document.size / (1024 * 1024)).toFixed(2)} MB)`).join("\n")
          : "No documents on file",
      },
    ];

    return (
      <CustomerOverviewRecord
        backHref="/account?section=profile-overview"
        fields={fields}
        kind={kind}
        recordId={profile.publicId}
        routeId="overview"
        recordType="Customer Profile"
        siteName={siteName}
        title={profile.name}
      />
    );
  }

  if (kind === "kyc") {
    const kyc = await prisma.kycRecord.findFirst({
      where: { id: recordId, marketplaceUserId: customer.id },
      select: {
        id: true,
        publicId: true,
        status: true,
        legalName: true,
        documentType: true,
        country: true,
        submittedAt: true,
        reviewedAt: true,
        updatedAt: true,
        documents: {
          orderBy: { createdAt: "desc" },
          select: { fileName: true, size: true, createdAt: true },
        },
      },
    });
    if (!kyc) notFound();
    const fields = [
      { label: "Verification ID", value: kyc.publicId },
      { label: "Status", value: humanize(kyc.status) },
      { label: "Legal name", value: kyc.legalName ?? "Not recorded" },
      { label: "Document type", value: kyc.documentType ? humanize(kyc.documentType) : "Not recorded" },
      { label: "Country", value: kyc.country ?? "Not recorded" },
      { label: "Submitted", value: formatDate(kyc.submittedAt) },
      { label: "Last reviewed", value: formatDate(kyc.reviewedAt) },
      { label: "Last updated", value: formatDate(kyc.updatedAt) },
      {
        label: "Documents",
        value: kyc.documents.length
          ? kyc.documents.map((document) => `${document.fileName} (${(document.size / (1024 * 1024)).toFixed(2)} MB) · ${formatDate(document.createdAt)}`).join("\n")
          : "No documents on file",
      },
    ];

    return (
      <CustomerOverviewRecord
        backHref="/account?section=profile-overview"
        fields={fields}
        kind={kind}
        recordId={kyc.id}
        recordType="Identity Verification"
        siteName={siteName}
        title="Customer Identity Verification"
      />
    );
  }

  if (kind === "preference") {
    const profile = await prisma.marketplaceUser.findUnique({
      where: { id: customer.id },
      select: { publicId: true, notificationPreferences: true },
    });
    if (!profile) notFound();
    const preferenceData = isRecord(profile.notificationPreferences)
      ? profile.notificationPreferences
      : {};
    const preferenceOptions: Record<string, { key: string; label: string; description: string }> = {
      "listing-updates": { key: "listingUpdates", label: "Listing updates", description: "Updates to listings you have saved or contacted ILS about." },
      "inquiry-updates": { key: "inquiryUpdates", label: "Inquiry updates", description: "Changes to inquiry status or assignment." },
      "message-updates": { key: "messageUpdates", label: "Message updates", description: "Replies from an Agent or ILS Support." },
      "deal-updates": { key: "dealUpdates", label: "Deal updates", description: "Changes to recorded purchases and rentals." },
      "account-updates": { key: "accountUpdates", label: "Account updates", description: "Profile and identity-verification updates." },
    };
    const selectedPreference = preferenceOptions[recordId];
    if (selectedPreference) {
      const value = preferenceData[selectedPreference.key];
      const enabled = typeof value === "boolean" ? value : true;
      const fields = [
        { label: "Customer ID", value: profile.publicId },
        { label: "Preference", value: selectedPreference.label },
        { label: "Description", value: selectedPreference.description },
        { label: "Saved value", value: enabled ? "Enabled" : "Disabled" },
        { label: "Updated", value: "Managed in Customer Notification Preferences" },
      ];
      return (
        <CustomerOverviewRecord
          backHref="/account?section=settings-overview"
          fields={fields}
          kind={kind}
          recordId={recordId}
          recordType="Account Preference"
          siteName={siteName}
          title={selectedPreference.label}
        />
      );
    }

    if (recordId === "two-factor") {
      const fields = [
        { label: "Customer ID", value: profile.publicId },
        { label: "Setting", value: "Two-factor authentication" },
        { label: "Availability", value: "Not currently available for Customer accounts" },
      ];
      return (
        <CustomerOverviewRecord
          backHref="/account?section=settings-overview"
          fields={fields}
          kind={kind}
          recordId={recordId}
          recordType="Account Security Setting"
          siteName={siteName}
          title="Two-factor authentication"
        />
      );
    }

    if (recordId === "privacy") {
      const fields = [
        { label: "Customer ID", value: profile.publicId },
        { label: "Setting", value: "Customer data privacy" },
        { label: "Access scope", value: "Saved listings, inquiries, messages, and transactions are scoped to this account." },
        { label: "Sharing", value: "Record pages require a signed-in Customer account. QR codes do not create public access." },
      ];
      return (
        <CustomerOverviewRecord
          backHref="/account?section=settings-overview"
          fields={fields}
          kind={kind}
          recordId={recordId}
          recordType="Privacy Setting"
          siteName={siteName}
          title="Customer data privacy"
        />
      );
    }
  }

  notFound();
}
