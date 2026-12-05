"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type ListingEditValues = {
  id: string;
  title: string;
  description: string;
  category: string;
  listingType: string;
  price: string;
  location: string;
  imageUrls: string[];
};

export default function ListingEditForm({
  listing,
}: {
  listing: ListingEditValues;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSaving(true);

    const formData = new FormData(event.currentTarget);
    const field = (name: string) => formData.get(name)?.toString() ?? "";
    const payload = {
      title: field("title"),
      description: field("description"),
      category: field("category"),
      listingType: field("listingType"),
      price: field("price"),
      location: field("location"),
      imageUrls: field("imageUrls"),
    };

    try {
      const response = await fetch(
        `/api/admin/listings/${encodeURIComponent(listing.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this listing.");
        return;
      }

      router.push(`/admin/listings/${encodeURIComponent(listing.id)}`);
      router.refresh();
    } catch {
      setMessage("A connection error occurred. Your changes were not saved.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      onSubmit={saveListing}
    >
      <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Listing title
          <input
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            maxLength={200}
            name="title"
            required
            defaultValue={listing.title}
          />
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Category
          <select
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            defaultValue={listing.category}
            name="category"
          >
            <option value="">Not selected</option>
            <option value="HOUSE">House</option>
            <option value="LAND">Land</option>
            <option value="CAR">Vehicle</option>
            <option value="OTHER">Other</option>
          </select>
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Listing type
          <select
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            defaultValue={listing.listingType}
            name="listingType"
          >
            <option value="">Not selected</option>
            <option value="SALE">For sale</option>
            <option value="RENT">For rent</option>
          </select>
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Price (RWF)
          <input
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            inputMode="decimal"
            name="price"
            pattern="[0-9]{1,14}(\.[0-9]{1,2})?"
            placeholder="Leave blank if not provided"
            defaultValue={listing.price}
            type="text"
          />
        </label>

        <label className="text-sm font-semibold text-slate-700">
          Location
          <input
            className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            maxLength={200}
            name="location"
            defaultValue={listing.location}
          />
        </label>

        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Description
          <textarea
            className="mt-2 min-h-32 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal leading-6 outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            maxLength={5000}
            name="description"
            defaultValue={listing.description}
          />
        </label>

        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Property photo URLs
          <textarea
            className="mt-2 min-h-28 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal leading-6 outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            maxLength={42000}
            name="imageUrls"
            placeholder="Enter one HTTP or HTTPS image URL per line"
            defaultValue={listing.imageUrls.join("\n")}
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Up to 20 existing HTTP or HTTPS photo links. Upload photos and
            private PDF documents from the listing record page.
          </span>
        </label>
      </div>

      {message ? (
        <p
          aria-live="polite"
          className="mx-5 mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:mx-6"
          role="alert"
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
        <Link
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          href={`/admin/listings/${encodeURIComponent(listing.id)}`}
        >
          Cancel
        </Link>
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0b4d8c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:opacity-60"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
