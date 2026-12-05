import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPrisma } from "@/lib/prisma";
import safeImageUrl from "@/lib/safe-image-url";
import { sanitizeSellerRichText } from "@/lib/seller-rich-text";
import { sellerHouseFeatureEntries } from "@/lib/seller-listing-validation";
import PropertyPhotoGallery from "./property-photo-gallery";
import TrackListingView from "./track-listing-view";

type Props = { params: Promise<{ listingId: string }> };

function formatPrice(value: { toString(): string } | null) {
  if (!value) return "Contact ILS for price";
  return `RWF ${Number(value.toString()).toLocaleString("en-RW")}`;
}

function humanize(value: string | null) {
  if (!value) return "Property";
  if (value === "CAR") return "Vehicle";
  if (value === "OTHER") return "Other property";
  return value.charAt(0) + value.slice(1).toLowerCase();
}

function getWhatsAppHref(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  const number = digits.startsWith("0") ? `250${digits.slice(1)}` : digits;
  return number.length >= 10 && number.length <= 15
    ? `https://wa.me/${number}`
    : null;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

async function PropertyDetails({ params }: Props) {
  const { listingId } = await params;
  const listing = await getPrisma().listing.findFirst({
    where: { id: listingId, status: "APPROVED" },
    select: {
      title: true,
      description: true,
      categoryDetails: true,
      houseFeatures: true,
      category: true,
      listingType: true,
      rentalPeriod: true,
      availableFrom: true,
      availableUntil: true,
      price: true,
      location: true,
      imageUrls: true,
      createdAt: true,
      assignedAgent: {
        select: {
          id: true,
          name: true,
          phone: true,
          status: true,
          isActive: true,
          profilePhotoMimeType: true,
        },
      },
      media: {
        where: { kind: "PHOTO" },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      },
    },
  });
  if (!listing) {
    notFound();
  }

  const uploadedPhotos = listing.media.map(
    (media) =>
      `/api/listings/${encodeURIComponent(listingId)}/media/${encodeURIComponent(media.id)}`,
  );
  const legacyPhotos = listing.imageUrls
    .map(safeImageUrl)
    .filter((url): url is string => url !== null);
  const photos = [...uploadedPhotos, ...legacyPhotos];
  const houseFeatures = sellerHouseFeatureEntries(listing.houseFeatures);
  const descriptionContent = sanitizeSellerRichText(listing.description ?? "");
  const categoryDetailsContent = sanitizeSellerRichText(listing.categoryDetails ?? "");
  const listingType =
    listing.listingType === "SALE"
      ? "For sale"
      : listing.listingType === "RENT"
        ? "For rent"
        : "Property listing";
  const rentalPeriod =
    listing.rentalPeriod === "DAY"
      ? "per day"
      : listing.rentalPeriod === "MONTH"
        ? "per month"
        : listing.rentalPeriod === "YEAR"
          ? "per year"
          : null;
  const assignedAgent =
    listing.assignedAgent?.status === "APPROVED" &&
    listing.assignedAgent.isActive
      ? listing.assignedAgent
      : null;
  const chatHref = assignedAgent
    ? `/whatsapp/guest?listingId=${encodeURIComponent(listingId)}`
    : null;
  const whatsappHref = getWhatsAppHref(assignedAgent?.phone ?? null);
  return (
    <main className="min-h-screen bg-[#f7f9fc] text-slate-900">
      <TrackListingView listingId={listingId} />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link className="flex items-center gap-3" href="/">
            <Image
              alt="ILS Rwanda House Land"
              className="h-11 w-[66px] rounded bg-white object-contain"
              height={768}
              priority
              src="/ils-rwanda-logo.png"
              width={1152}
            />
            <span className="hidden text-sm font-bold text-[#092f57] sm:block">
              Rwanda House Land
            </span>
          </Link>
          <Link
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            href="/admin/login"
          >
            Sign in
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6 sm:py-10">
        <p className="text-sm font-semibold text-[#1768ac]">
          {humanize(listing.category)} · {listingType}
        </p>
        {listing.listingType === "RENT" && rentalPeriod ? (
          <p className="mt-1 text-sm font-medium text-slate-600">
            Rent {rentalPeriod}
            {listing.availableFrom && listing.availableUntil
              ? ` · Available ${new Intl.DateTimeFormat("en-RW", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kigali" }).format(listing.availableFrom)} to ${new Intl.DateTimeFormat("en-RW", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kigali" }).format(listing.availableUntil)}`
              : ""}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#092f57] sm:text-4xl">
              {listing.title}
            </h1>
            {listing.location ? (
              <p className="mt-2 text-sm text-slate-500">{listing.location}</p>
            ) : null}
          </div>
        </div>

        <section className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.9fr)_minmax(320px,0.95fr)]">
          <PropertyPhotoGallery
            listingType={listing.listingType ?? ""}
            photos={photos}
            title={listing.title}
          />
          <div className="space-y-5">
            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Asking price
              </p>
              <p className="mt-1 text-3xl font-extrabold text-emerald-700">
                {formatPrice(listing.price)}
              </p>
              {listing.listingType === "RENT" && rentalPeriod ? (
                <p className="mt-1 text-sm text-slate-500">
                  Payable {rentalPeriod.replace("per ", "")}
                </p>
              ) : null}
              {chatHref ? (
                <Link
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"
                  href={chatHref}
                >
                  <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2.8 2.5a1 1 0 0 1 1-.8h2.5a1 1 0 0 1 1 .8l.6 2.7a1 1 0 0 1-.3 1l-1.6 1.3a12 12 0 0 0 5.5 5.5l1.3-1.6a1 1 0 0 1 1-.3l2.7.6a1 1 0 0 1 .8 1v2.5a1 1 0 0 1-.8 1A14.5 14.5 0 0 1 2.8 2.5Z" />
                  </svg>
                  Call the agent
                </Link>
              ) : null}
              {whatsappHref ? (
                <a
                  className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100"
                  href={whatsappHref}
                  rel="noreferrer"
                  target="_blank"
                >
                  <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M10 1.5a8.3 8.3 0 0 0-7.1 12.6L2 18l4-.9A8.3 8.3 0 1 0 10 1.5Zm0 14.9a6.6 6.6 0 0 1-3.3-.9l-.2-.1-2.4.6.6-2.3-.2-.3A6.6 6.6 0 1 1 10 16.4Zm3.6-4.9c-.2-.1-1.1-.6-1.3-.6-.2-.1-.3-.1-.4.1-.1.2-.5.6-.6.7-.1.1-.2.1-.4 0-.2-.1-.8-.3-1.5-.9-.5-.4-.9-1-.9-1.2-.1-.2 0-.3.1-.4l.3-.3.2-.3c.1-.1 0-.2 0-.3l-.6-1.4c-.2-.4-.3-.4-.4-.4h-.4c-.1 0-.3.1-.5.2-.2.2-.7.7-.7 1.6 0 .9.7 1.8.8 1.9.1.1 1.4 2.1 3.4 2.9.5.2.9.3 1.2.4.5.1.9.1 1.2.1.4-.1 1.1-.5 1.3-.9.2-.4.2-.8.1-.9-.1-.1-.2-.1-.4-.2Z" />
                  </svg>
                  WhatsApp
                </a>
              ) : null}
              <Link
                className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111827] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#1f2937] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300"
                href={chatHref ?? `/contact?listingId=${encodeURIComponent(listingId)}`}
              >
                <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 20 20">
                  <rect height="13" rx="1.5" width="16" x="2" y="3.5" />
                  <path d="m3 5 7 5 7-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Send a message
              </Link>
            </aside>
            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Listed by
              </p>
              {assignedAgent ? (
                <Link
                  className="mt-4 flex items-center gap-3"
                  href={`/agents/${encodeURIComponent(assignedAgent.id)}`}
                >
                  <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-500 bg-slate-100 text-lg font-bold text-[#073b70]">
                    {assignedAgent.profilePhotoMimeType ? (
                      <Image
                        alt={assignedAgent.name}
                        className="object-cover"
                        fill
                        sizes="64px"
                        src={`/api/agents/${encodeURIComponent(assignedAgent.id)}/photo`}
                        unoptimized
                      />
                    ) : (
                      initials(assignedAgent.name)
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-extrabold text-slate-900">
                      {assignedAgent.name}
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-600">
                      <svg aria-hidden="true" className="size-3.5" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M10 1.5 3 4v5c0 4.3 2.9 7.8 7 9.5 4.1-1.7 7-5.2 7-9.5V4l-7-2.5Zm-1 11.7L5.8 10l1.4-1.4L9 10.4l3.8-3.8 1.4 1.4L9 13.2Z" />
                      </svg>
                      Verified agent
                    </span>
                  </span>
                </Link>
              ) : (
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  ILS Rwanda House Land
                </p>
              )}
            </aside>
          </div>
        </section>

        {photos.length > 0 ? (
          <section aria-labelledby="property-photos-heading" className="mt-8">
            <h2
              className="mb-4 text-lg font-bold text-slate-900"
              id="property-photos-heading"
            >
              Property photos
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
              {photos.map((photo, index) => (
                <a
                  aria-label={`Open photo ${index + 1} of ${listing.title}`}
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm"
                  href={photo}
                  key={`${photo}-gallery-${index}`}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Image
                    alt={`${listing.title} photo ${index + 1}`}
                    className="object-cover transition duration-300 group-hover:scale-105"
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    src={photo}
                    unoptimized
                  />
                </a>
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-lg font-bold text-slate-900">Description</h2>
            {descriptionContent?.plainText ? (
              <div
                className="mt-3 break-words text-sm leading-7 text-slate-600 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#1768ac] [&_blockquote]:pl-4 [&_h1]:my-3 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:my-3 [&_img]:max-h-80 [&_img]:rounded-lg [&_img]:object-contain [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc"
                dangerouslySetInnerHTML={{ __html: descriptionContent.html }}
              />
            ) : (
              <p className="mt-3 text-sm leading-7 text-slate-600">Contact ILS for more information.</p>
            )}
          </section>
          {categoryDetailsContent?.plainText ? (
            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-bold text-slate-900">
                {listing.category === "HOUSE" ? "House features" : listing.category === "LAND" ? "Land details" : listing.category === "CAR" ? "Vehicle details" : "Item details"}
              </h2>
              <div
                className="mt-3 break-words text-sm leading-7 text-slate-600 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#1768ac] [&_blockquote]:pl-4 [&_h1]:my-3 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:my-3 [&_img]:max-h-80 [&_img]:rounded-lg [&_img]:object-contain [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc"
                dangerouslySetInnerHTML={{ __html: categoryDetailsContent.html }}
              />
            </section>
          ) : null}
          {houseFeatures.length ? (
            <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-bold text-slate-900">Home amenities</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {houseFeatures.map(({ key, label, count }) => (
                  <div className="rounded-lg bg-slate-50 p-3" key={key}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="mt-1 text-lg font-bold text-slate-800">{count}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-bold text-slate-900">
              Interested in this listing?
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Contact ILS and include the listing name in your message.
            </p>
            <Link
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-[#073b70] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0b4d8c]"
              href={`/contact?listingId=${encodeURIComponent(listingId)}`}
            >
              Contact ILS
            </Link>
            <p className="mt-4 text-xs text-slate-400">
              Listed {new Intl.DateTimeFormat("en-RW", {
                month: "long",
                year: "numeric",
                timeZone: "Africa/Kigali",
              }).format(listing.createdAt)}
            </p>
          </aside>
        </div>
      </div>

      <footer className="bg-[#092f57] px-5 py-4 text-center text-xs text-blue-100/80">
        ILS Rwanda House Land · Powered by ILPHOTEX
      </footer>
    </main>
  );
}

export default function PropertyPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f9fc] text-sm text-slate-600">
          Loading property details…
        </main>
      }
    >
      <PropertyDetails params={props.params} />
    </Suspense>
  );
}
