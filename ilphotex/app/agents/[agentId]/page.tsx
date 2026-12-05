import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import SavedListingButton from "@/app/account/saved-listing-button";
import { getSignedInCustomer } from "@/lib/customer-support-auth";
import { getPrisma } from "@/lib/prisma";
import safeImageUrl from "@/lib/safe-image-url";

type Props = {
  params: Promise<{ agentId: string }>;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function listingImage(listing: {
  id: string;
  media: { id: string }[];
  imageUrls: string[];
}) {
  if (listing.media[0]) {
    return `/api/listings/${encodeURIComponent(listing.id)}/media/${encodeURIComponent(listing.media[0].id)}`;
  }
  return listing.imageUrls
    .map(safeImageUrl)
    .find((url): url is string => url !== null) ?? null;
}

function getWhatsAppHref(phone: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  const number = digits.startsWith("0") ? `250${digits.slice(1)}` : digits;
  return number.length >= 10 && number.length <= 15
    ? `https://wa.me/${number}`
    : null;
}

export default async function AgentProfilePage({ params }: Props) {
  const { agentId } = await params;
  const prisma = getPrisma();
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, status: "APPROVED", isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      province: true,
      district: true,
      createdAt: true,
      profilePhotoMimeType: true,
      _count: {
        select: { listings: { where: { status: "APPROVED" } } },
      },
      listings: {
        where: { status: "APPROVED" },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          title: true,
          category: true,
          listingType: true,
          price: true,
          location: true,
          imageUrls: true,
          media: {
            where: { kind: "PHOTO" },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });
  if (!agent) notFound();

  const customer = await getSignedInCustomer();
  const savedListings = customer && agent.listings.length
    ? await prisma.customerSavedListing.findMany({
        where: {
          customerId: customer.id,
          listingId: { in: agent.listings.map((listing) => listing.id) },
        },
        select: { listingId: true },
      })
    : [];
  const savedListingIds = new Set(savedListings.map((item) => item.listingId));
  const location = [agent.district, agent.province].filter(Boolean).join(", ");
  const photoUrl = `/api/agents/${encodeURIComponent(agent.id)}/photo`;
  const whatsappHref = getWhatsAppHref(agent.phone);
  const callHref = agent.phone
    ? `tel:${agent.phone.replace(/[^\d+]/g, "")}`
    : null;
  const since = new Intl.DateTimeFormat("en-RW", {
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(agent.createdAt);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link className="font-bold text-[#073b70]" href="/">ILS Rwanda House Land</Link>
          <Link className="text-sm font-semibold text-[#1768ac] hover:underline" href="/agents">All agents</Link>
        </div>
      </header>
      <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 sm:py-8">
        <Link className="text-sm font-semibold text-[#1768ac] hover:text-[#073b70] hover:underline" href="/agents">← Back to agents</Link>
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-20 bg-gradient-to-r from-[#111827] via-[#073b70] to-[#1768ac] sm:h-28" />
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="-mt-12 flex flex-col gap-3 sm:-mt-14 sm:flex-row sm:items-end sm:gap-4">
              <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-[#1768ac] to-[#073b70] text-2xl font-extrabold text-white shadow-lg sm:size-28">
                {agent.profilePhotoMimeType ? (
                  <Image alt={agent.name} className="object-cover" fill sizes="112px" src={photoUrl} unoptimized />
                ) : (
                  initials(agent.name)
                )}
              </div>
              <div className="min-w-0 pb-1">
                <h1 className="text-2xl font-extrabold leading-tight text-[#17253a] sm:text-3xl">{agent.name}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-bold text-[#1768ac]">
                    <svg aria-hidden="true" className="size-3.5 text-[#80c813]" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M10 1.7 12.2 4l3.2-.2.8 3.1 2.7 1.8-1.2 3 1.2 3-2.7 1.8-.8 3.1-3.2-.2L10 21.7l-2.2-2.3-3.2.2-.8-3.1L1.1 14.7l1.2-3-1.2-3 2.7-1.8.8-3.1 3.2.2L10 1.7Zm-1.1 12.8 5-5-1.4-1.4-3.6 3.6-1.5-1.5L6 11.6l2.9 2.9Z" />
                    </svg>
                    Verified agent
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Since {since}</span>
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <svg aria-hidden="true" className="size-3.5 text-[#1768ac]" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 20 20">
                    <path d="M16 8.2c0 4.2-6 9-6 9s-6-4.8-6-9a6 6 0 1 1 12 0Z" />
                    <circle cx="10" cy="8" r="2" />
                  </svg>
                  {location || "Rwanda"}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <svg aria-hidden="true" className="size-3.5 text-[#1768ac]" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M3 2h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm2 3v2h2V5H5Zm0 4v2h2V9H5Zm0 4v2h2v-2H5Zm4-8v2h6V5H9Zm0 4v2h6V9H9Zm0 4v2h6v-2H9Z" />
                  </svg>
                  {agent._count.listings} {agent._count.listings === 1 ? "property listed" : "properties listed"}
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              {callHref ? (
                <a className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1768ac] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#12598f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200" href={callHref}>
                  <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2.8 2.5a1 1 0 0 1 1-.8h2.5a1 1 0 0 1 1 .8l.6 2.7a1 1 0 0 1-.3 1l-1.6 1.3a12 12 0 0 0 5.5 5.5l1.3-1.6a1 1 0 0 1 1-.3l2.7.6a1 1 0 0 1 .8 1v2.5a1 1 0 0 1-.8 1A14.5 14.5 0 0 1 2.8 2.5Z" />
                  </svg>
                  Call agent
                </a>
              ) : null}
              {whatsappHref ? (
                <a className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-[#073b70] transition hover:bg-[#eaf3fb] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200" href={whatsappHref} rel="noreferrer" target="_blank">
                  <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M10 1.5a8.3 8.3 0 0 0-7.1 12.6L2 18l4-.9A8.3 8.3 0 1 0 10 1.5Zm0 14.9a6.6 6.6 0 0 1-3.3-.9l-.2-.1-2.4.6.6-2.3-.2-.3A6.6 6.6 0 1 1 10 16.4Zm3.6-4.9c-.2-.1-1.1-.6-1.3-.6-.2-.1-.3-.1-.4.1-.1.2-.5.6-.6.7-.1.1-.2.1-.4 0-.2-.1-.8-.3-1.5-.9-.5-.4-.9-1-.9-1.2-.1-.2 0-.3.1-.4l.3-.3.2-.3c.1-.1 0-.2 0-.3l-.6-1.4c-.2-.4-.3-.4-.4-.4h-.4c-.1 0-.3.1-.5.2-.2.2-.7.7-.7 1.6 0 .9.7 1.8.8 1.9.1.1 1.4 2.1 3.4 2.9.5.2.9.3 1.2.4.5.1.9.1 1.2.1.4-.1 1.1-.5 1.3-.9.2-.4.2-.8.1-.9-.1-.1-.2-.1-.4-.2Z" />
                  </svg>
                  WhatsApp
                </a>
              ) : null}
              <a className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0b4d8c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200" href="#properties">
                <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M3 2h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm2 3v10h2V5H5Zm4 4v6h2V9H9Zm4-3v9h2V6h-2Z" />
                </svg>
                View properties
              </a>
            </div>

            {agent.phone || agent.email ? (
              <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-slate-200 pt-4 text-sm text-slate-600">
                {agent.phone ? (
                  <a className="inline-flex items-center gap-2 hover:text-[#1768ac]" href={callHref ?? undefined}>
                    <svg aria-hidden="true" className="size-4 text-[#1768ac]" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M2.8 2.5a1 1 0 0 1 1-.8h2.5a1 1 0 0 1 1 .8l.6 2.7a1 1 0 0 1-.3 1l-1.6 1.3a12 12 0 0 0 5.5 5.5l1.3-1.6a1 1 0 0 1 1-.3l2.7.6a1 1 0 0 1 .8 1v2.5a1 1 0 0 1-.8 1A14.5 14.5 0 0 1 2.8 2.5Z" />
                    </svg>
                    {agent.phone}
                  </a>
                ) : null}
                {agent.email ? (
                  <a className="inline-flex items-center gap-2 break-all hover:text-[#1768ac]" href={`mailto:${agent.email}`}>
                    <svg aria-hidden="true" className="size-4 shrink-0 text-[#1768ac]" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M2 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v.4l-8 5-8-5V4Zm0 2.8 7.5 4.7a1 1 0 0 0 1 0L18 6.8V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6.8Z" />
                    </svg>
                    {agent.email}
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="mt-10 scroll-mt-6" id="properties" aria-labelledby="agent-properties-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#17253a] sm:text-2xl" id="agent-properties-heading">
              <svg aria-hidden="true" className="size-5 shrink-0 text-[#1768ac]" fill="currentColor" viewBox="0 0 20 20">
                <path d="M3 2h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm2 3v10h2V5H5Zm4 4v6h2V9H9Zm4-3v9h2V6h-2Z" />
              </svg>
              Properties by {agent.name.split(/\s+/)[0]}
            </h2>
            <span className="shrink-0 text-xs text-slate-500">{agent._count.listings} listings</span>
          </div>
          {agent.listings.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {agent.listings.map((listing) => {
                const image = listingImage(listing);
                const category = listing.category
                  ? listing.category === "CAR"
                    ? "Vehicle"
                    : listing.category.charAt(0) + listing.category.slice(1).toLowerCase()
                  : "Property";
                return (
                  <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md" key={listing.id}>
                    <div className="relative h-40 bg-gradient-to-br from-[#073b70] to-[#1768ac]">
                      {image ? (
                        <Image alt={listing.title} className="object-cover" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" src={image} unoptimized />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm font-semibold text-white/80">ILS Rwanda House Land</div>
                      )}
                      <span className="absolute left-2 top-2 rounded-full bg-[#80c813] px-2.5 py-1 text-[11px] font-bold text-white">Available</span>
                      <div className="absolute right-2 top-2 rounded-full bg-white/95 p-1 shadow-sm">
                        <SavedListingButton initialSaved={savedListingIds.has(listing.id)} listingId={listing.id} compact />
                      </div>
                    </div>
                    <div className="p-3">
                      <h3 className="truncate text-sm font-semibold text-slate-800" title={listing.title}>{listing.title}</h3>
                      <p className="mt-1 text-sm font-extrabold text-[#1768ac]">
                        {listing.price ? `RWF ${Number(listing.price.toString()).toLocaleString("en-RW")}` : "Contact ILS for price"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{category} · {listing.listingType === "RENT" ? "Rent" : "Sale"}</p>
                      <p className="mt-1 flex items-center gap-1 truncate text-xs text-slate-500" title={listing.location ?? undefined}>
                        <svg aria-hidden="true" className="size-3.5 shrink-0 text-[#1768ac]" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 20 20">
                          <path d="M16 8.2c0 4.2-6 9-6 9s-6-4.8-6-9a6 6 0 1 1 12 0Z" />
                          <circle cx="10" cy="8" r="2" />
                        </svg>
                        {listing.location ?? "Location not provided"}
                      </p>
                      <Link className="mt-3 inline-flex min-h-9 w-full items-center justify-center rounded-lg bg-[#1768ac] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#12598f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200" href={`/property/${encodeURIComponent(listing.id)}`}>
                        View Details
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-600">
              This agent has no approved property listings yet.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
