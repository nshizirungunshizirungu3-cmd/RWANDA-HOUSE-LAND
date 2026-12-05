"use client";

import Image from "next/image";
import { useState } from "react";

type Props = {
  photos: string[];
  title: string;
  listingType: string;
};

export default function PropertyPhotoGallery({
  photos,
  title,
  listingType,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activePhoto = photos[activeIndex];
  const typeLabel =
    listingType === "RENT"
      ? "For Rent"
      : listingType === "SALE"
        ? "For Sale"
        : "Property listing";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="relative h-[260px] bg-slate-200 sm:h-[420px]">
        {activePhoto ? (
          <Image
            alt={`${title} photo ${activeIndex + 1}`}
            className="object-cover"
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 66vw"
            src={activePhoto}
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#073b70] to-[#1768ac] text-sm font-semibold text-white/80">
            ILS Rwanda House Land
          </div>
        )}
        <div className="absolute left-3 right-3 top-3 flex items-start justify-between gap-2">
          <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow">
            Available
          </span>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow">
            {typeLabel}
          </span>
        </div>
      </div>
      {photos.length > 1 ? (
        <div
          aria-label="Property photos"
          className="flex gap-2 overflow-x-auto p-3"
          role="group"
        >
          {photos.map((photo, index) => (
            <button
              aria-label={`Show photo ${index + 1} of ${title}`}
              aria-pressed={activeIndex === index}
              className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition sm:h-[72px] sm:w-24 ${
                activeIndex === index
                  ? "border-[#1768ac]"
                  : "border-transparent opacity-80 hover:opacity-100"
              }`}
              key={`${photo}-${index}`}
              onClick={() => setActiveIndex(index)}
              type="button"
            >
              <Image
                alt=""
                className="object-cover"
                fill
                sizes="96px"
                src={photo}
                unoptimized
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}