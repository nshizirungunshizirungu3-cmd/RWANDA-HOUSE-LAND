"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import LocationMapPicker from "./location-map-picker";

type ListingFields = {
  title: string;
  category: string;
  listingType: string;
  price: string;
  location: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
};

const fieldClass =
  "mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal";

export default function AgentListingEditForm({
  listingId,
  initial,
}: {
  listingId: string;
  initial: ListingFields;
}) {
  const router = useRouter();
  const [coordinates, setCoordinates] = useState<[number, number] | null>(
    initial.latitude === null || initial.longitude === null
      ? null
      : [initial.latitude, initial.longitude],
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formData = new FormData(event.currentTarget);
    const value = (key: string) => formData.get(key)?.toString() ?? "";
    try {
      const response = await fetch(
        `/api/agent/listings/${encodeURIComponent(listingId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: value("title"),
            category: value("category"),
            listingType: value("listingType"),
            price: value("price"),
            location: value("location"),
            description: value("description"),
            latitude: coordinates?.[0] ?? null,
            longitude: coordinates?.[1] ?? null,
          }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this listing.");
        return;
      }
      setMessage("Listing saved and submitted for ILS review.");
      router.refresh();
    } catch {
      setMessage("Connection error. The listing was not updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-slate-800">
        Edit listing details
      </summary>
      <form className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2" onSubmit={submit}>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
          Listing title
          <input className={fieldClass} defaultValue={initial.title} maxLength={200} minLength={3} name="title" required />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Category
          <select className={fieldClass} defaultValue={initial.category} name="category" required>
            <option value="HOUSE">House</option>
            <option value="LAND">Land</option>
            <option value="CAR">Car</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Sale or rent
          <select className={fieldClass} defaultValue={initial.listingType} name="listingType" required>
            <option value="SALE">For sale</option>
            <option value="RENT">For rent</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Price (RWF)
          <input className={fieldClass} defaultValue={initial.price} max="99999999999999.99" min="0.01" name="price" required step="0.01" type="number" />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
          Address
          <textarea className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal" defaultValue={initial.location} maxLength={500} minLength={3} name="location" required />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
          Description
          <textarea className="mt-1 min-h-28 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal leading-6" defaultValue={initial.description} maxLength={5000} minLength={10} name="description" required />
        </label>
        <div className="sm:col-span-2">
          <h3 className="text-xs font-semibold text-slate-600">Map location</h3>
          <div className="mt-2">
            <LocationMapPicker
              latitude={coordinates?.[0] ?? null}
              longitude={coordinates?.[1] ?? null}
              onChange={setCoordinates}
            />
          </div>
        </div>
        {message ? (
          <p aria-live="polite" className="text-sm text-slate-600 sm:col-span-2" role="status">{message}</p>
        ) : null}
        <div className="flex justify-end sm:col-span-2">
          <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
            {busy ? "Saving…" : "Save and send for review"}
          </button>
        </div>
      </form>
    </details>
  );
}
