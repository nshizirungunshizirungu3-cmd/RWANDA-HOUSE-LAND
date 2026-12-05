"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import LocationMapPicker from "./location-map-picker";

type SellerOption = { id: string; name: string };

export default function AgentListingForm({
  sellers,
}: {
  sellers: SellerOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [coordinates, setCoordinates] = useState<[number, number] | null>(null);
  const [category, setCategory] = useState("HOUSE");
  const [documentType, setDocumentType] = useState("PROPERTY_OWNERSHIP");
  const [reviewing, setReviewing] = useState(false);
  const [preview, setPreview] = useState<Record<string, string> | null>(null);
  const [submittedListingId, setSubmittedListingId] = useState<string | null>(null);

  const documentTypeOptions =
    category === "LAND"
      ? [
          ["LAND_TITLE", "Land title"],
          ["PROPERTY_OWNERSHIP", "Ownership document"],
          ["OTHER", "Other"],
        ]
      : category === "CAR"
        ? [
            ["VEHICLE_REGISTRATION", "Vehicle registration"],
            ["OTHER", "Other"],
          ]
        : category === "HOUSE"
          ? [
              ["PROPERTY_OWNERSHIP", "Ownership document"],
              ["OCCUPANCY_PERMIT", "Occupancy permit"],
              ["OTHER", "Other"],
            ]
          : [["OTHER", "Other"]];

  function showPreview() {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const data = new FormData(form);
    const text = (name: string) => data.get(name)?.toString() ?? "";
    const address = ["country", "province", "district", "sector", "cell", "village"]
      .map((key) => text(key).trim())
      .filter(Boolean)
      .join(", ");
    const photos = data.getAll("photos").filter(
      (file): file is File => file instanceof File && file.size > 0,
    );
    const documents = data.getAll("documents").filter(
      (file): file is File => file instanceof File && file.size > 0,
    );
    setPreview({
      title: text("title"),
      category,
      listingType: text("listingType"),
      price: text("price"),
      seller: sellers.find((seller) => seller.id === text("sellerId"))?.name ?? "Agent listing",
      address,
      latitude: coordinates?.[0].toFixed(6) ?? "Not pinned",
      longitude: coordinates?.[1].toFixed(6) ?? "Not pinned",
      description: text("description"),
      photos: photos.map((file) => file.name).join(", ") || "No uploaded photos",
      documents: documents.map((file) => file.name).join(", ") || "No documents",
    });
    setReviewing(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    if (!reviewing) {
      showPreview();
      return;
    }
    const formData = new FormData(event.currentTarget);
    const value = (name: string) => formData.get(name)?.toString() ?? "";
    const address = ["country", "province", "district", "sector", "cell", "village"]
      .map((key) => value(key).trim())
      .filter(Boolean)
      .join(", ");
    try {
      const response = await fetch("/api/agent/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: value("title"),
          category: value("category"),
          listingType: value("listingType"),
          price: value("price"),
          location: address,
          description: value("description"),
          imageUrls: value("imageUrls"),
          sellerId: value("sellerId"),
          latitude: coordinates?.[0] ?? null,
          longitude: coordinates?.[1] ?? null,
        }),
      });
      const result: { error?: string; listingId?: string } = await response.json();
      if (!response.ok || !result.listingId) {
        setMessage(result.error ?? "Unable to submit this listing.");
        return;
      }
      setSubmittedListingId(result.listingId);
      const photos = formData.getAll("photos").filter(
        (file): file is File => file instanceof File && file.size > 0,
      );
      const documents = formData.getAll("documents").filter(
        (file): file is File => file instanceof File && file.size > 0,
      );
      const uploads = [
        ...photos.map((file) => ({ file, kind: "PHOTO" as const })),
        ...documents.map((file) => ({ file, kind: "DOCUMENT" as const })),
      ];
      try {
        for (const upload of uploads) {
          const mediaForm = new FormData();
          mediaForm.set("kind", upload.kind);
          mediaForm.set("file", upload.file);
          if (upload.kind === "DOCUMENT") {
            mediaForm.set("documentType", value("documentType"));
          }
          const mediaResponse = await fetch(
            `/api/agent/listings/${encodeURIComponent(result.listingId)}/media`,
            { method: "POST", body: mediaForm },
          );
          const mediaResult: { error?: string } = await mediaResponse.json();
          if (!mediaResponse.ok) {
            setMessage(
              `Listing submitted, but a file could not be uploaded: ${mediaResult.error ?? "Upload failed."}`,
            );
            return;
          }
        }
      } catch {
        setMessage("Listing submitted, but a file upload failed. Open the listing to retry.");
        return;
      }
      router.push(`/agent/listings/${encodeURIComponent(result.listingId)}`);
      router.refresh();
    } catch {
      setMessage("Connection error. The listing was not submitted.");
    } finally {
      setBusy(false);
    }
  }

  const fieldClass =
    "mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100";

  if (submittedListingId) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-emerald-800">Listing submitted for approval</h2>
        <p aria-live="polite" className="mt-2 text-sm text-slate-600" role="status">
          {message || "The listing is pending ILS review."}
        </p>
        <Link
          className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white"
          href={`/agent/listings/${encodeURIComponent(submittedListingId)}`}
        >
          View submitted listing
        </Link>
      </section>
    );
  }

  return (
    <form
      ref={formRef}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      onSubmit={submit}
    >
      <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6" hidden={reviewing}>
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Listing title
          <input
            className={fieldClass}
            maxLength={200}
            minLength={3}
            name="title"
            required
          />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Category
          <select
            className={fieldClass}
            name="category"
            onChange={(event) => {
              const nextCategory = event.target.value;
              setCategory(nextCategory);
              setDocumentType(
                nextCategory === "LAND"
                  ? "LAND_TITLE"
                  : nextCategory === "CAR"
                    ? "VEHICLE_REGISTRATION"
                    : nextCategory === "OTHER"
                      ? "OTHER"
                      : "PROPERTY_OWNERSHIP",
              );
            }}
            required
            value={category}
          >
            <option value="HOUSE">House</option>
            <option value="LAND">Land</option>
            <option value="CAR">Car</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Sale or rent
          <select className={fieldClass} defaultValue="" name="listingType" required>
            <option disabled value="">Choose listing type</option>
            <option value="SALE">For sale</option>
            <option value="RENT">For rent</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Price (RWF)
          <input
            className={fieldClass}
            inputMode="decimal"
            max="99999999999999.99"
            min="0"
            name="price"
            pattern="[0-9]{1,14}(\\.[0-9]{1,2})?"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Seller
          <select className={fieldClass} defaultValue="" name="sellerId">
            <option value="">My Agent listing</option>
            {sellers.map((seller) => (
              <option key={seller.id} value={seller.id}>
                {seller.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="mb-1 text-sm font-semibold text-slate-700">Property address</legend>
          {["country", "province", "district", "sector", "cell", "village"].map((field) => (
            <label className="text-xs font-semibold capitalize text-slate-600" key={field}>
              {field}
              <input
                className={fieldClass}
                maxLength={100}
                name={field}
                required
              />
            </label>
          ))}
        </fieldset>
        <div className="sm:col-span-2">
          <h3 className="text-sm font-semibold text-slate-700">
            Pin the property on the map
          </h3>
          <p className="mb-2 mt-1 text-xs font-normal text-slate-500">
            Map coordinates are optional. OpenStreetMap provides map tiles; choose the property location by clicking the map.
          </p>
          <LocationMapPicker
            latitude={coordinates?.[0] ?? null}
            longitude={coordinates?.[1] ?? null}
            onChange={setCoordinates}
          />
        </div>
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Description
          <textarea
            className="mt-1 min-h-32 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal leading-6 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            maxLength={5000}
            name="description"
            required
          />
        </label>
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Upload listing photos (optional)
          <input
            accept="image/jpeg,image/png,image/webp"
            className={`${fieldClass} h-auto py-2`}
            multiple
            name="photos"
            type="file"
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">
            JPEG, PNG, or WebP photos up to 5 MB each. Up to 20 photos per listing.
          </span>
        </label>
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">
            Property document type (optional)
            <select
              className={fieldClass}
              name="documentType"
              onChange={(event) => setDocumentType(event.target.value)}
              value={documentType}
            >
              {documentTypeOptions.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Upload property documents (PDF, optional)
            <input
              accept="application/pdf"
              className={`${fieldClass} h-auto py-2`}
              multiple
              name="documents"
              type="file"
            />
          </label>
        </div>
      </div>
      {reviewing && preview ? (
        <section className="p-5 sm:p-6">
          <h3 className="text-lg font-bold text-slate-900">Review your listing</h3>
          <p className="mt-1 text-sm text-slate-500">
            Confirm the details before sending this listing to ILS for approval.
          </p>
          <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            {Object.entries(preview).map(([label, value]) => (
              <div className="min-w-0" key={label}>
                <dt className="text-xs font-medium capitalize text-slate-500">{label}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words font-semibold text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 rounded-lg bg-blue-50 px-4 py-3 text-xs text-blue-900">
            Your listing will be submitted as pending. Only ILS staff can approve or reject it.
          </p>
        </section>
      ) : null}
      {message ? (
        <p aria-live="polite" className="px-5 pt-4 text-sm text-red-700 sm:px-6" role="alert">
          {message}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
        <Link
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          href="/agent/listings?section=my-listings"
        >
          Cancel
        </Link>
        {reviewing ? (
          <>
            <button
              className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
              onClick={() => setReviewing(false)}
              type="button"
            >
              Back to edit
            </button>
            <button
              className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? "Submitting…" : "Submit for approval"}
            </button>
          </>
        ) : (
          <button
            className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]"
            onClick={showPreview}
            type="button"
          >
            Continue to review
          </button>
        )}
      </div>
    </form>
  );
}
