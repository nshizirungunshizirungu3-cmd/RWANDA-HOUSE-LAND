"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import LocationMapPicker from "@/app/agent/location-map-picker";
import SellerRichTextEditor from "./seller-rich-text-editor";
import {
  sellerHouseFeatureEntries,
  sellerHouseFeatureOptions,
  type SellerHouseFeatureKey,
} from "@/lib/seller-listing-validation";

type Preview = {
  title: string;
  category: string;
  listingType: string;
  price: string;
  address: string;
  mapLocation: string;
  description: string;
  documents: string;
  categoryDetails: string;
  houseFeatures: string;
  landUpi: string;
  rentalPeriod: string;
  availability: string;
};

type SelectedPhoto = { file: File; previewUrl: string };
const maxProductPhotos = 8;
const maxProductPhotoSize = 5 * 1024 * 1024;
const fieldClass = "mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100";

function plainText(value: string) {
  return new DOMParser().parseFromString(value, "text/html").body.textContent?.trim() ?? "";
}

export default function SellerListingForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoPreviewUrlsRef = useRef<Set<string>>(new Set());
  const [step, setStep] = useState(1);
  const [category, setCategory] = useState("HOUSE");
  const [listingType, setListingType] = useState("");
  const [description, setDescription] = useState("");
  const [categoryDetails, setCategoryDetails] = useState("");
  const [selectedHouseFeatures, setSelectedHouseFeatures] = useState<Set<SellerHouseFeatureKey>>(() => new Set());
  const [houseFeatureCounts, setHouseFeatureCounts] = useState<Partial<Record<SellerHouseFeatureKey, string>>>({});
  const [selectedPhotos, setSelectedPhotos] = useState<SelectedPhoto[]>([]);
  const [documentType, setDocumentType] = useState("PROPERTY_OWNERSHIP");
  const [coordinates, setCoordinates] = useState<[number, number] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [submittedListingId, setSubmittedListingId] = useState<string | null>(null);

  useEffect(() => () => {
    photoPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const documentOptions =
    category === "LAND"
      ? [["LAND_TITLE", "Land title"], ["PROPERTY_OWNERSHIP", "Ownership document"], ["OTHER", "Other"]]
      : category === "CAR"
        ? [["VEHICLE_REGISTRATION", "Vehicle registration"], ["OTHER", "Other"]]
        : category === "HOUSE"
          ? [["PROPERTY_OWNERSHIP", "Ownership document"], ["OCCUPANCY_PERMIT", "Occupancy permit"], ["OTHER", "Other"]]
          : [["OTHER", "Other"]];

  function values() {
    const data = new FormData(formRef.current ?? undefined);
    const value = (name: string) => data.get(name)?.toString().trim() ?? "";
    return { data, value };
  }

  function getHouseFeatureValues(data: FormData) {
    if (category !== "HOUSE") return null;
    const selected = new Set(data.getAll("houseFeatureEnabled").map(String));
    return Object.fromEntries(
      sellerHouseFeatureOptions.flatMap(({ key }) => {
        if (!selected.has(key)) return [];
        return [[key, Number(data.get(`houseFeatureCount_${key}`))]];
      }),
    );
  }

  function addProductPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choose a JPEG, PNG or WebP product photo.");
      return;
    }
    if (file.size < 1) {
      setMessage("The selected photo is empty. Choose another image.");
      return;
    }
    if (file.size > maxProductPhotoSize) {
      setMessage("Each product photo must be 5 MB or smaller.");
      return;
    }
    if (selectedPhotos.length >= maxProductPhotos) {
      setMessage(`You can add up to ${maxProductPhotos} product photos.`);
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    photoPreviewUrlsRef.current.add(previewUrl);
    setSelectedPhotos((current) => [...current, { file, previewUrl }]);
    setMessage("");
  }

  function removeProductPhoto(index: number) {
    const photo = selectedPhotos[index];
    if (photo) {
      URL.revokeObjectURL(photo.previewUrl);
      photoPreviewUrlsRef.current.delete(photo.previewUrl);
    }
    setSelectedPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index));
  }

  function continueToNextStep() {
    setMessage("");
    const activeStep = formRef.current?.querySelector<HTMLElement>(`[data-step="${step}"]`);
    const controls = activeStep?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
    for (const control of controls ?? []) {
      if (!control.checkValidity()) {
        control.reportValidity();
        return;
      }
    }
    if (activeStep?.querySelector('[data-rich-text-invalid="true"]')) {
      setMessage("Please shorten or adjust the formatted text before continuing.");
      return;
    }
    if (step === 1 && category !== "HOUSE" && plainText(categoryDetails).length < 10) {
      setMessage("Product details must contain at least 10 characters.");
      return;
    }
    if (step === 2 && coordinates === null) {
      setMessage("Choose the product location on the map or use your current location before continuing.");
      return;
    }
    if (step === 3 && plainText(description).length < 10) {
      setMessage("Description must contain at least 10 characters.");
      return;
    }
    if (step === 3 && selectedPhotos.length === 0) {
      setMessage("Choose at least one product photo to continue.");
      return;
    }
    if (step === 3) {
      const { data, value } = values();
      const address = ["country", "province", "district", "sector", "cell", "village"]
        .map((key) => value(key))
        .filter(Boolean)
        .join(", ");
      const documents = data.getAll("documents").filter((file): file is File => file instanceof File && file.size > 0);
      const houseFeatures = getHouseFeatureValues(data);
      setPreview({
        title: value("title"),
        category: category === "HOUSE" ? "House" : category === "LAND" ? "Land" : category === "CAR" ? "Car" : "Other",
        listingType: listingType === "SALE" ? "Sell" : "Rent",
        rentalPeriod: value("rentalPeriod") === "DAY" ? "Per day" : value("rentalPeriod") === "MONTH" ? "Per month" : value("rentalPeriod") === "YEAR" ? "Per year" : "Not applicable",
        availability: listingType === "RENT" ? `${value("availableFrom")} – ${value("availableUntil")}` : "For sale",
        price: `RWF ${Number(value("price")).toLocaleString("en-RW")}`,
        address,
        mapLocation: coordinates
          ? `${coordinates[0].toFixed(6)}, ${coordinates[1].toFixed(6)}`
          : "Not selected",
        description: plainText(value("description")),
        categoryDetails: category === "HOUSE" ? "Not required" : plainText(value("categoryDetails")),
        houseFeatures: category === "HOUSE"
          ? sellerHouseFeatureEntries(houseFeatures).map(({ label, count }) => `${label}: ${count}`).join(", ") || "None selected"
          : "Not applicable",
        landUpi: category === "LAND" ? value("landUpi") : "Not applicable",
        documents: documents.map((file) => file.name).join(", ") || "No documents selected",
      });
    }
    setStep((current) => Math.min(current + 1, 4));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (step < 4) {
      continueToNextStep();
      return;
    }
    const { data, value } = values();
    const address = ["country", "province", "district", "sector", "cell", "village"]
      .map((key) => value(key))
      .filter(Boolean)
      .join(", ");
    const photos = selectedPhotos.map(({ file }) => file);
    const documents = data.getAll("documents").filter((file): file is File => file instanceof File && file.size > 0);
    const houseFeatures = getHouseFeatureValues(data);
    if (photos.length < 1 || photos.length > maxProductPhotos || documents.length > 10) {
      setMessage(`Choose 1 to ${maxProductPhotos} photos and up to 10 documents.`);
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/seller/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: value("title"),
          category,
          listingType: value("listingType"),
          rentalPeriod: listingType === "RENT" ? value("rentalPeriod") : null,
          availableFrom: listingType === "RENT" ? value("availableFrom") : null,
          availableUntil: listingType === "RENT" ? value("availableUntil") : null,
          price: value("price"),
          location: address,
          description: value("description"),
          categoryDetails: value("categoryDetails"),
          houseFeatures,
          landUpi: category === "LAND" ? value("landUpi") : null,
          latitude: coordinates?.[0] ?? null,
          longitude: coordinates?.[1] ?? null,
        }),
      });
      const result: { error?: string; listingId?: string } = await response.json();
      if (!response.ok || !result.listingId) {
        setMessage(result.error ?? "Unable to submit your product.");
        return;
      }
      setSubmittedListingId(result.listingId);

      const uploads = [
        ...photos.map((file) => ({ file, kind: "PHOTO" })),
        ...documents.map((file) => ({ file, kind: "DOCUMENT" })),
      ];
      for (const upload of uploads) {
        const mediaForm = new FormData();
        mediaForm.set("kind", upload.kind);
        mediaForm.set("file", upload.file);
        if (upload.kind === "DOCUMENT") mediaForm.set("documentType", value("documentType"));
        const mediaResponse = await fetch(`/api/seller/listings/${encodeURIComponent(result.listingId)}/media`, {
          method: "POST",
          body: mediaForm,
        });
        const mediaResult: { error?: string } = await mediaResponse.json();
        if (!mediaResponse.ok) {
          setMessage(`Product submitted, but a file could not be uploaded: ${mediaResult.error ?? "Upload failed."}`);
          return;
        }
      }
      router.push(`/seller/records/listing/${encodeURIComponent(result.listingId)}`);
      router.refresh();
    } catch {
      setMessage("Connection error. Check your products before trying again.");
    } finally {
      setBusy(false);
    }
  }

  if (submittedListingId) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-base font-bold text-emerald-800">Product submitted for approval</h3>
        <p aria-live="polite" className="mt-2 text-sm text-slate-600" role="status">{message || "Your product is pending ILS review."}</p>
        <Link className="mt-4 inline-flex rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white" href={`/seller/records/listing/${encodeURIComponent(submittedListingId)}`}>View product</Link>
      </section>
    );
  }

  const steps = ["Product details", "Location", "Documents", "Review & submit"];
  return (
    <form className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" noValidate onSubmit={submit} ref={formRef}>
      <ol aria-label="Product submission steps" className="grid grid-cols-2 border-b border-slate-100 bg-slate-50 sm:grid-cols-4">
        {steps.map((label, index) => (
          <li aria-current={step === index + 1 ? "step" : undefined} className={`border-b-2 px-2 py-3 text-center text-xs font-semibold sm:px-4 ${step === index + 1 ? "border-[#1768ac] text-[#073b70]" : "border-transparent text-slate-400"}`} key={label}>
            <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-white text-[10px]">{index + 1}</span>{label}
          </li>
        ))}
      </ol>

      <fieldset className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6" data-step="1" hidden={step !== 1}>
        <legend className="sr-only">Product details</legend>
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Product name
          <input className={fieldClass} maxLength={200} minLength={3} name="title" required />
        </label>
        <label className="text-sm font-semibold text-slate-700">Category
          <select className={fieldClass} name="category" onChange={(event) => {
            const next = event.target.value;
            setCategory(next);
            if (next !== "HOUSE") setSelectedHouseFeatures(new Set());
            setDocumentType(next === "LAND" ? "LAND_TITLE" : next === "CAR" ? "VEHICLE_REGISTRATION" : next === "OTHER" ? "OTHER" : "PROPERTY_OWNERSHIP");
          }} value={category}>
            <option value="HOUSE">House</option><option value="LAND">Land</option><option value="CAR">Car</option><option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-700">Sell or rent
          <select className={fieldClass} name="listingType" onChange={(event) => setListingType(event.target.value)} required value={listingType}>
            <option disabled value="">Choose one</option><option value="SALE">Sell</option><option value="RENT">Rent</option>
          </select>
        </label>
        {listingType === "RENT" ? (
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Rental billing period
            <select className={fieldClass} defaultValue="" name="rentalPeriod" required>
              <option disabled value="">Choose billing period</option><option value="DAY">Per day</option><option value="MONTH">Per month</option><option value="YEAR">Per year</option>
            </select>
          </label>
        ) : null}
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Price (RWF)
          <input className={fieldClass} inputMode="decimal" max="99999999999999.99" min="0" name="price" pattern="[0-9]{1,14}(\\.[0-9]{1,2})?" required step="0.01" type="number" />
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
        {category === "HOUSE" ? (
          <input name="categoryDetails" type="hidden" value={categoryDetails} />
        ) : (
          <div className="sm:col-span-2">
            <label className="text-sm font-semibold text-slate-700" htmlFor="seller-listing-category-details">
              {category === "LAND" ? "Land details" : category === "CAR" ? "Vehicle details" : "Item details"}
            </label>
            <SellerRichTextEditor
              id="seller-listing-category-details"
              label="Product details"
              maxTextLength={3000}
              name="categoryDetails"
              onChange={setCategoryDetails}
              value={categoryDetails}
            />
            <p className="mt-1 text-xs font-normal text-slate-500">Add at least 10 characters of details for this product.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6" data-step="2" hidden={step !== 2}>
        <legend className="sr-only">Product location</legend>
        <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="mb-1 text-sm font-semibold text-slate-700">Product address</legend>
          {["country", "province", "district", "sector", "cell", "village"].map((field) => (
            <label className="text-xs font-semibold capitalize text-slate-600" key={field}>{field}
              <input className={fieldClass} maxLength={100} name={field} required />
            </label>
          ))}
        </fieldset>
        {listingType === "RENT" ? (
          <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
            <legend className="mb-1 text-sm font-semibold text-slate-700">Rental availability</legend>
            <label className="text-xs font-semibold text-slate-600">Available from
              <input className={fieldClass} name="availableFrom" required type="date" />
            </label>
            <label className="text-xs font-semibold text-slate-600">Available until
              <input className={fieldClass} name="availableUntil" required type="date" />
            </label>
          </fieldset>
        ) : null}
        <div className="sm:col-span-2">
          <h3 className="text-sm font-semibold text-slate-700">Pin the product location</h3>
          <p className="mb-2 mt-1 text-xs text-slate-500">Choose the property&apos;s exact position on the map, or use your current location and adjust the pin if needed. A map pin is required.</p>
          <LocationMapPicker latitude={coordinates?.[0] ?? null} longitude={coordinates?.[1] ?? null} onChange={setCoordinates} />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6" data-step="3" hidden={step !== 3}>
        <legend className="sr-only">Documents and photos</legend>
        <div className="sm:col-span-2">
          <label className="text-sm font-semibold text-slate-700" htmlFor="seller-listing-description">Description</label>
          <SellerRichTextEditor
            id="seller-listing-description"
            label="Description"
            name="description"
            onChange={setDescription}
            value={description}
          />
          <p className="mt-1 text-xs font-normal text-slate-500">Add at least 10 characters describing your product.</p>
        </div>
        {category === "LAND" ? (
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Land UPI
            <input className={fieldClass} maxLength={100} minLength={3} name="landUpi" required />
            <span className="mt-1 block text-xs font-normal text-slate-500">Enter the parcel UPI as shown on the land documents.</span>
          </label>
        ) : null}
        <section className="sm:col-span-2" aria-labelledby="product-photos-heading">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800" id="product-photos-heading">Product photos</h3>
              <p className="mt-1 text-xs text-slate-500">Choose at least one photo, up to {maxProductPhotos}. JPEG, PNG or WebP · 5 MB each.</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{selectedPhotos.length}/{maxProductPhotos}</span>
          </div>
          {selectedPhotos.length ? (
            <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {selectedPhotos.map(({ file, previewUrl }, index) => (
                <li className="relative max-w-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-sm" key={`${file.name}-${index}`}>
                  <Image alt={file.name} className="aspect-square w-full rounded-lg object-cover" height={160} src={previewUrl} unoptimized width={160} />
                  <p className="mt-2 truncate text-xs font-medium text-slate-700" title={file.name}>{file.name}</p>
                  <button
                    aria-label={`Remove ${file.name}`}
                    className="absolute right-3 top-3 flex size-7 items-center justify-center rounded-full bg-white/95 text-lg font-bold leading-none text-slate-700 shadow hover:bg-red-50 hover:text-red-700"
                    onClick={() => removeProductPhoto(index)}
                    type="button"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <p className="text-sm font-medium text-slate-700">No photos selected yet</p>
              <p className="mt-1 text-xs text-slate-500">Add a clear photo so customers can see your product.</p>
            </div>
          )}
          {selectedPhotos.length > 0 && selectedPhotos.length < maxProductPhotos ? (
            <p className="mt-4 text-sm font-semibold text-slate-700">Other photos</p>
          ) : null}
          <button
            className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg border border-[#1768ac] bg-white px-4 py-2 text-sm font-semibold text-[#1768ac] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={selectedPhotos.length >= maxProductPhotos}
            onClick={() => photoInputRef.current?.click()}
            type="button"
          >
            {selectedPhotos.length === 0
              ? "Choose photo"
              : selectedPhotos.length >= maxProductPhotos
                ? "Maximum photos added"
                : "Choose another photo"}
          </button>
          <input
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={addProductPhoto}
            ref={photoInputRef}
            type="file"
          />
        </section>
        <label className="text-xs font-semibold text-slate-600">Document type
          <select className={fieldClass} name="documentType" onChange={(event) => setDocumentType(event.target.value)} value={documentType}>
            {documentOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Supporting documents (optional)
          <input accept="application/pdf" className={`${fieldClass} h-auto py-2`} multiple name="documents" type="file" />
          <span className="mt-1 block font-normal text-slate-500">PDF only · up to 10 documents · 10 MB each.</span>
        </label>
      </fieldset>

      {step === 4 && preview ? (
        <section className="p-5 sm:p-6">
          <h3 className="text-lg font-bold text-slate-900">Review your product</h3>
          <p className="mt-1 text-sm text-slate-500">Check the details before sending this product to ILS for approval.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => { setMessage(""); setStep(1); }} type="button">Edit product details</button>
            <button className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => { setMessage(""); setStep(2); }} type="button">Edit location</button>
            <button className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => { setMessage(""); setStep(3); }} type="button">Edit documents & photos</button>
          </div>
          <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            {Object.entries(preview).map(([label, value]) => (
              <div className="min-w-0" key={label}>
                <dt className="text-xs font-medium capitalize text-slate-500">{label.replace(/([A-Z])/g, " $1")}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words font-semibold text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
          <section className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-800">Product photos</h4>
              <span className="text-xs font-medium text-slate-500">{selectedPhotos.length} selected</span>
            </div>
            <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {selectedPhotos.map(({ file, previewUrl }, index) => (
                <li className="max-w-40 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2" key={`${file.name}-${index}`}>
                  <Image alt={file.name} className="aspect-square w-full rounded-lg object-cover" height={160} src={previewUrl} unoptimized width={160} />
                  <p className="mt-2 truncate text-xs font-medium text-slate-700" title={file.name}>{file.name}</p>
                </li>
              ))}
            </ul>
          </section>
          <p className="mt-4 rounded-lg bg-blue-50 px-4 py-3 text-xs text-blue-900">New products are pending ILS approval. Only ILS staff can approve or reject them. Listing fee payment is tracked separately in My Balance.</p>
        </section>
      ) : null}
      {message ? <p aria-live="polite" className="px-5 pt-4 text-sm text-red-700 sm:px-6" role="alert">{message}</p> : null}
      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
        <Link className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100" href="/seller/products?section=all">Cancel</Link>
        <div className="flex flex-wrap justify-end gap-2">
          {step > 1 ? <button className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700" onClick={() => setStep((current) => current - 1)} type="button">Back</button> : null}
          {step < 4 ? <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c]" onClick={continueToNextStep} type="button">Next</button> : <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60" disabled={busy} type="submit">{busy ? "Submitting…" : "Submit for approval"}</button>}
        </div>
      </div>
    </form>
  );
}
