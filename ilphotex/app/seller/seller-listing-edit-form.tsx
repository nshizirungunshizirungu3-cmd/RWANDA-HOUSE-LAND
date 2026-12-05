"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import LocationMapPicker from "@/app/agent/location-map-picker";
import {
  sellerHouseFeatureOptions,
  type SellerHouseFeatureKey,
  type SellerHouseFeatures,
} from "@/lib/seller-listing-validation";
import SellerRichTextEditor from "./seller-rich-text-editor";

type ListingValues = {
  publicId: string;
  title: string;
  category: string;
  categoryDetails: string;
  houseFeatures: SellerHouseFeatures;
  landUpi: string;
  listingType: string;
  rentalPeriod: string | null;
  availableFrom: string;
  availableUntil: string;
  price: string;
  location: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  status: string;
};

const fieldClass = "mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100";

function plainText(value: string) {
  return new DOMParser().parseFromString(value, "text/html").body.textContent?.trim() ?? "";
}

export default function SellerListingEditForm({ listing }: { listing: ListingValues }) {
  const router = useRouter();
  const [category, setCategory] = useState(listing.category);
  const [listingType, setListingType] = useState(listing.listingType);
  const [description, setDescription] = useState(listing.description);
  const [categoryDetails, setCategoryDetails] = useState(listing.categoryDetails);
  const [selectedHouseFeatures, setSelectedHouseFeatures] = useState<Set<SellerHouseFeatureKey>>(
    () => new Set(Object.keys(listing.houseFeatures) as SellerHouseFeatureKey[]),
  );
  const [houseFeatureCounts, setHouseFeatureCounts] = useState<Partial<Record<SellerHouseFeatureKey, string>>>(
    () => Object.fromEntries(Object.entries(listing.houseFeatures).map(([key, count]) => [key, String(count)])),
  );
  const [point, setPoint] = useState<[number, number] | null>(
    listing.latitude === null || listing.longitude === null ? null : [listing.latitude, listing.longitude],
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const text = (key: string) => form.get(key)?.toString().trim() ?? "";
    if (formElement.querySelector('[data-rich-text-invalid="true"]')) {
      setMessage("Please shorten or adjust the formatted text before saving.");
      setBusy(false);
      return;
    }
    if (plainText(text("description")).length < 10 || (category !== "HOUSE" && plainText(text("categoryDetails")).length < 10)) {
      setMessage(category === "HOUSE"
        ? "Description must contain at least 10 characters."
        : "Description and product details must each contain at least 10 characters.");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch(`/api/seller/listings/${encodeURIComponent(listing.publicId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: text("title"),
          category,
          categoryDetails: text("categoryDetails"),
          houseFeatures: category === "HOUSE"
            ? Object.fromEntries(
                sellerHouseFeatureOptions.flatMap(({ key }) =>
                  form.getAll("houseFeatureEnabled").includes(key)
                    ? [[key, Number(form.get(`houseFeatureCount_${key}`))]]
                    : [],
                ),
              )
            : null,
          landUpi: category === "LAND" ? text("landUpi") : null,
          listingType,
          rentalPeriod: listingType === "RENT" ? text("rentalPeriod") : null,
          availableFrom: listingType === "RENT" ? text("availableFrom") : null,
          availableUntil: listingType === "RENT" ? text("availableUntil") : null,
          price: text("price"),
          location: text("location"),
          description: text("description"),
          latitude: point?.[0] ?? null,
          longitude: point?.[1] ?? null,
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this product.");
        return;
      }
      router.push(`/seller/records/listing/${encodeURIComponent(listing.publicId)}`);
      router.refresh();
    } catch {
      setMessage("Connection error. Product changes were not saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Product name
          <input className={fieldClass} defaultValue={listing.title} maxLength={200} minLength={3} name="title" required />
        </label>
        <label className="text-sm font-semibold text-slate-700">Category
          <select className={fieldClass} name="category" onChange={(event) => {
            const next = event.target.value;
            setCategory(next);
            if (next !== "HOUSE") setSelectedHouseFeatures(new Set());
          }} required value={category}>
            <option value="HOUSE">House</option><option value="LAND">Land</option><option value="CAR">Car</option><option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">Sell or rent
          <select className={fieldClass} name="listingType" onChange={(event) => setListingType(event.target.value)} required value={listingType}>
            <option value="SALE">Sell</option><option value="RENT">Rent</option>
          </select>
        </label>
        {listingType === "RENT" ? (
          <>
            <label className="text-sm font-semibold text-slate-700">Rental billing period
              <select className={fieldClass} defaultValue={listing.rentalPeriod ?? ""} name="rentalPeriod" required>
                <option disabled value="">Choose billing period</option><option value="DAY">Per day</option><option value="MONTH">Per month</option><option value="YEAR">Per year</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Available from
              <input className={fieldClass} defaultValue={listing.availableFrom} name="availableFrom" required type="date" />
            </label>
            <label className="text-sm font-semibold text-slate-700">Available until
              <input className={fieldClass} defaultValue={listing.availableUntil} name="availableUntil" required type="date" />
            </label>
          </>
        ) : null}
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Price (RWF)
          <input className={fieldClass} max="99999999999999.99" min="0.01" name="price" required step="0.01" type="number" defaultValue={listing.price} />
        </label>
        {category === "HOUSE" ? (
          <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
            <legend className="px-1 text-sm font-bold text-slate-800">House features</legend>
            <p className="mb-3 text-xs font-normal text-slate-500">Select the features available. Turn one on to enter its quantity.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {sellerHouseFeatureOptions.map(({ key, label }) => {
                const checked = selectedHouseFeatures.has(key);
                return (
                  <div className="rounded-lg border border-slate-200 bg-white p-3" key={key}>
                    <label className="flex min-h-6 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        checked={checked}
                        className="size-4 accent-[#1768ac]"
                        name="houseFeatureEnabled"
                        onChange={(event) => {
                          const checked = event.currentTarget.checked;
                          setSelectedHouseFeatures((current) => {
                            const next = new Set(current);
                            if (checked) next.add(key);
                            else next.delete(key);
                            return next;
                          });
                        }}
                        type="checkbox"
                        value={key}
                      />
                      {label}
                    </label>
                    {checked ? (
                      <label className="mt-2 block text-xs font-medium text-slate-600">
                        Number
                        <input
                          className={fieldClass}
                          max="99"
                          min="1"
                          name={`houseFeatureCount_${key}`}
                          onChange={(event) => setHouseFeatureCounts((current) => ({ ...current, [key]: event.target.value }))}
                          required
                          type="number"
                          value={houseFeatureCounts[key] ?? "1"}
                        />
                      </label>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ) : null}
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Location
          <input className={fieldClass} defaultValue={listing.location} maxLength={500} minLength={3} name="location" required />
        </label>
        <div className="sm:col-span-2">
          <h2 className="text-sm font-semibold text-slate-700">Map location</h2>
          <LocationMapPicker latitude={point?.[0] ?? null} longitude={point?.[1] ?? null} onChange={setPoint} />
        </div>
        <div className="sm:col-span-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="seller-edit-description">Description</label>
          <SellerRichTextEditor
            id="seller-edit-description"
            label="Description"
            name="description"
            onChange={setDescription}
            value={description}
          />
        </div>
        {category === "HOUSE" ? (
          <input name="categoryDetails" type="hidden" value={categoryDetails} />
        ) : (
          <div className="sm:col-span-2">
            <label className="text-sm font-semibold text-slate-700" htmlFor="seller-edit-category-details">
              {category === "LAND" ? "Land details" : category === "CAR" ? "Vehicle details" : "Item details"}
            </label>
            <SellerRichTextEditor
              id="seller-edit-category-details"
              label="Product details"
              maxTextLength={3000}
              name="categoryDetails"
              onChange={setCategoryDetails}
              value={categoryDetails}
            />
          </div>
        )}
        {category === "LAND" ? (
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Land UPI
            <input className={fieldClass} defaultValue={listing.landUpi} maxLength={100} minLength={3} name="landUpi" required />
          </label>
        ) : null}
      </div>
      <p className="mt-4 rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-900">
        {listing.status === "REJECTED"
          ? "Saving your changes sends this product back to ILS for approval."
          : "Changes are saved as pending and must be approved by ILS before appearing publicly."}
      </p>
      {message ? <p aria-live="polite" className="mt-3 text-sm text-red-700" role="alert">{message}</p> : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700" onClick={() => router.back()} type="button">Cancel</button>
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Saving…" : "Save and resubmit"}</button>
      </div>
    </form>
  );
}
