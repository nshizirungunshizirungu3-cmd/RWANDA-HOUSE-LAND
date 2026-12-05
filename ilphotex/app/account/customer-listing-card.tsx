import Image from "next/image";
import Link from "next/link";
import SavedListingButton from "./saved-listing-button";

export type CustomerListingCardData = {
  id: string;
  title: string;
  category: string | null;
  listingType: string | null;
  price: string | null;
  location: string | null;
  imageUrl: string | null;
};

function formatPrice(value: string | null) {
  if (!value) return "Contact ILS for price";
  const amount = Number(value);
  return `RWF ${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

export default function CustomerListingCard({
  listing,
  saved,
}: {
  listing: CustomerListingCardData;
  saved: boolean;
}) {
  const detailHref = `/property/${encodeURIComponent(listing.id)}`;
  const contactHref = `/contact?listingId=${encodeURIComponent(listing.id)}`;
  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative">
        <Link aria-label={`View ${listing.title}`} className="relative block h-44 bg-gradient-to-br from-sky-100 to-blue-100" href={detailHref}>
          {listing.imageUrl ? (
            <Image
              alt={listing.title}
              className="object-cover"
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              src={listing.imageUrl}
              unoptimized
            />
          ) : (
            <span className="flex h-full items-center justify-center text-sm font-semibold text-sky-700">ILS Rwanda House Land</span>
          )}
        </Link>
        <div className="absolute right-3 top-3">
          <SavedListingButton compact initialSaved={saved} listingId={listing.id} />
        </div>
      </div>
      <div className="p-4">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">
          {listing.category ?? "Property"} · {listing.listingType === "RENT" ? "For rent" : "For sale"}
        </p>
        <Link className="mt-1 block truncate text-sm font-bold text-slate-900 hover:text-sky-700" href={detailHref}>{listing.title}</Link>
        <p className="mt-1 truncate text-xs text-slate-500">{listing.location || "Rwanda"}</p>
        <p className="mt-3 text-sm font-bold text-emerald-700">{formatPrice(listing.price)}</p>
        <div className="mt-4 flex gap-2">
          <Link className="flex-1 rounded-lg bg-[#073b70] px-3 py-2 text-center text-xs font-semibold text-white transition hover:bg-[#0b4d8c]" href={detailHref}>View listing</Link>
          <Link aria-label={`Contact ILS about ${listing.title}`} className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-50" href={contactHref}>Contact ILS</Link>
        </div>
      </div>
    </article>
  );
}
