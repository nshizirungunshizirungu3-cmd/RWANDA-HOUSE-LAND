import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-auth";
import { getPrisma } from "@/lib/prisma";
import safeImageUrl from "@/lib/safe-image-url";
import { sanitizeSellerRichText } from "@/lib/seller-rich-text";
import { sellerHouseFeatureEntries } from "@/lib/seller-listing-validation";
import AdminShell from "../../admin-shell";
import AdminRecordHeader from "../../admin-record-header";
import RecordPdfActions from "../../record-pdf-actions";
import ListingMediaManager from "./listing-media-manager";
import ListingModerationActions from "../listing-moderation-actions";

type Props = { params: Promise<{ listingId: string }> };

const statusLabels: Record<string, string> = {
  PENDING: "Pending approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
  SOLD: "Sold",
  RENTED: "Rented",
  EXPIRED: "Expired",
};

const statusColors: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-violet-50 text-violet-700",
  SOLD: "bg-sky-50 text-sky-800",
  RENTED: "bg-blue-50 text-blue-800",
  EXPIRED: "bg-slate-100 text-slate-600",
};

function formatPrice(value: { toString(): string } | null) {
  if (!value) return "Not provided";
  return `RWF ${Number(value.toString()).toLocaleString("en-RW")}`;
}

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

function humanize(value: string | null) {
  if (!value) return "Not provided";
  return value.charAt(0) + value.slice(1).toLowerCase();
}

async function ListingDetails({ params }: Props) {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }

  const { listingId } = await params;
  const listing = await getPrisma().listing.findUnique({
    where: { id: listingId },
    include: {
      seller: { select: { id: true, name: true, email: true, phone: true } },
      assignedAgent: {
        select: { id: true, name: true, email: true, phone: true },
      },
      statusHistory: {
        orderBy: { createdAt: "desc" },
        include: { admin: { select: { name: true } } },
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
      activityHistory: {
        orderBy: { createdAt: "desc" },
        include: { admin: { select: { name: true } } },
      },
    },
  });
  if (!listing) {
    notFound();
  }
  const descriptionContent = sanitizeSellerRichText(listing.description ?? "");
  const categoryDetailsContent = sanitizeSellerRichText(listing.categoryDetails ?? "");
  const photos = listing.imageUrls
    .map(safeImageUrl)
    .filter((url): url is string => url !== null);

  return (
    <AdminShell
      active="listings"
      currentSubsection="all"
      adminName={admin.name}
      breadcrumb="ILS Admin / Listings"
      title="Listing Record"
    >
      <div className="mx-auto max-w-5xl py-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            href="/admin/listings"
          >
            Back to listings
          </Link>
          <Link
            className="inline-flex items-center gap-2 rounded-lg bg-[#073b70] px-3 py-2 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
            href={`/admin/listings/${encodeURIComponent(listing.id)}/edit`}
          >
            <svg
              aria-hidden="true"
              className="size-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
            </svg>
            Edit listing
          </Link>
        </div>
        <AdminRecordHeader
          recordId={listing.publicId}
          recordType="Listing"
          status={statusLabels[listing.status]}
          statusClass={statusColors[listing.status]}
          title={listing.title}
        />

        <section className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_0.8fr]">
          <div className="space-y-5">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Listing information
              </h2>
              <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {[
                  ["Category", humanize(listing.category)],
                  [
                    "Listing type",
                    listing.listingType === "SALE"
                      ? "For sale"
                      : listing.listingType === "RENT"
                        ? "For rent"
                        : "Not provided",
                  ],
                  ["Price", formatPrice(listing.price)],
                  ["Location", listing.location ?? "Not provided"],
                  ["Submitted", formatDate(listing.createdAt)],
                  ["Last updated", formatDate(listing.updatedAt)],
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
                  Description
                </h3>
                {descriptionContent?.plainText ? (
                  <div
                    className="mt-2 break-words text-sm leading-6 text-slate-600 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#1768ac] [&_blockquote]:pl-4 [&_h1]:my-3 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:my-3 [&_img]:max-h-80 [&_img]:rounded-lg [&_img]:object-contain [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc"
                    dangerouslySetInnerHTML={{ __html: descriptionContent.html }}
                  />
                ) : (
                  <p className="mt-2 text-sm leading-6 text-slate-600">No description was provided.</p>
                )}
              </div>
              {categoryDetailsContent?.plainText ? (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-bold text-slate-800">
                    {listing.category === "HOUSE" ? "House features" : "Additional details"}
                  </h3>
                  <div
                    className="mt-2 break-words text-sm leading-6 text-slate-600 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#1768ac] [&_blockquote]:pl-4 [&_h1]:my-3 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:my-3 [&_img]:max-h-80 [&_img]:rounded-lg [&_img]:object-contain [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc"
                    dangerouslySetInnerHTML={{ __html: categoryDetailsContent.html }}
                  />
                </div>
              ) : null}
              {listing.category === "HOUSE" && sellerHouseFeatureEntries(listing.houseFeatures).length ? (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-bold text-slate-800">House feature quantities</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {sellerHouseFeatureEntries(listing.houseFeatures).map(({ label, count }) => `${label}: ${count}`).join(" · ")}
                  </p>
                </div>
              ) : null}
              {photos.length > 0 ? (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-bold text-slate-800">
                    Listing photos
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {photos.map((photo, index) => (
                      <a
                        aria-label={`Open photo ${index + 1} of ${listing.title}`}
                        className="group relative h-44 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 bg-cover bg-center"
                        href={photo}
                        key={`${photo}-${index}`}
                        rel="noreferrer"
                        style={{
                          backgroundImage: `url("${photo}")`,
                        }}
                        target="_blank"
                      >
                        <span className="absolute inset-x-0 bottom-0 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-white">
                          Photo {index + 1}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-bold text-slate-800">
                    Listing photos
                  </h3>
                  <p className="mt-2 text-sm text-slate-500">
                    No photos are attached to this listing.
                  </p>
                </div>
              )}
            </article>

            <ListingMediaManager
              listingId={listing.id}
              media={listing.media.map((item) => ({
                ...item,
                createdAt: item.createdAt.toISOString(),
              }))}
            />

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Listing activity
              </h2>
              {listing.activityHistory.length > 0 ? (
                <ol className="mt-4 divide-y divide-slate-100">
                  {listing.activityHistory.map((entry) => (
                    <li className="py-3 first:pt-0 last:pb-0" key={entry.id}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {entry.description}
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
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No listing changes have been recorded.
                </p>
              )}
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Review history
              </h2>
              {listing.statusHistory.length > 0 ? (
                <ol className="mt-4 divide-y divide-slate-100">
                  {listing.statusHistory.map((entry) => (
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
                  No review actions have been recorded.
                </p>
              )}
            </article>
          </div>

          <div className="space-y-5">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Seller
              </h2>
              {listing.seller ? (
                <div className="mt-4 space-y-2 text-sm">
                  <p className="font-semibold text-slate-800">
                    {listing.seller.name}
                  </p>
                  <p className="text-slate-600">
                    {listing.seller.email ?? listing.seller.phone ?? "No contact"}
                  </p>
                  <Link
                    className="inline-flex pt-1 text-sm font-semibold text-[#1768ac] hover:underline"
                    href={`/admin/sellers/${listing.seller.id}`}
                  >
                    View seller profile
                  </Link>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No seller has been linked to this listing.
                </p>
              )}
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Assigned agent
              </h2>
              {listing.assignedAgent ? (
                <div className="mt-4 space-y-2 text-sm">
                  <p className="font-semibold text-slate-800">
                    {listing.assignedAgent.name}
                  </p>
                  <p className="text-slate-600">
                    {listing.assignedAgent.email ??
                      listing.assignedAgent.phone ??
                      "No contact"}
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  No agent has been assigned to this listing.
                </p>
              )}
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-slate-900">
                Review listing
              </h2>
              <div className="mt-4">
                <ListingModerationActions
                  listingId={listing.id}
                  status={listing.status}
                />
              </div>
            </article>
          </div>
        </section>
        <RecordPdfActions
          fields={[
            { label: "Status", value: statusLabels[listing.status] },
            { label: "Category", value: humanize(listing.category) },
            {
              label: "Listing type",
              value:
                listing.listingType === "SALE"
                  ? "For sale"
                  : listing.listingType === "RENT"
                    ? "For rent"
                    : "Not provided",
            },
            { label: "Price", value: formatPrice(listing.price) },
            { label: "Location", value: listing.location ?? "Not provided" },
            {
              label: "Seller",
              value: listing.seller?.name ?? "Not assigned",
            },
            {
              label: "Seller email",
              value: listing.seller?.email ?? "Not provided",
            },
            {
              label: "Seller phone",
              value: listing.seller?.phone ?? "Not provided",
            },
            {
              label: "Assigned agent",
              value: listing.assignedAgent?.name ?? "Not assigned",
            },
            {
              label: "Agent email",
              value: listing.assignedAgent?.email ?? "Not provided",
            },
            {
              label: "Agent phone",
              value: listing.assignedAgent?.phone ?? "Not provided",
            },
            {
              label: "Description",
              value: descriptionContent?.plainText || "Not provided",
            },
            {
              label: "Photos",
              value: photos.join("\n") || "No photos",
            },
            {
              label: "Property documents",
              value:
                "Private property documents are available in the admin record and are not included in shared PDFs.",
            },
            {
              label: "Review history",
              value:
                listing.statusHistory
                  .map((entry) => {
                    const transition = entry.fromStatus
                      ? `${statusLabels[entry.fromStatus]} → ${statusLabels[entry.toStatus]}`
                      : `Set to ${statusLabels[entry.toStatus]}`;
                    return `${transition} · ${formatDate(entry.createdAt)} · ${entry.admin.name}${entry.reason ? ` · ${entry.reason}` : ""}`;
                  })
                  .join("\n") || "No review actions",
            },
            { label: "Submitted", value: formatDate(listing.createdAt) },
          ]}
          publicPath={
            listing.status === "APPROVED"
              ? `/property/${listing.id}`
              : `/admin/listings/${listing.id}`
          }
          recordId={listing.publicId}
          recordType="Listing"
          title={listing.title}
        />
      </div>
    </AdminShell>
  );
}

export default function ListingDetailPage(props: Props) {
  return <ListingDetails params={props.params} />;
}
