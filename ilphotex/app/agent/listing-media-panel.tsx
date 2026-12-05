"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export type AgentListingMediaItem = {
  id: string;
  kind: "PHOTO" | "DOCUMENT";
  documentType: string | null;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
};

const documentTypeLabels: Record<string, string> = {
  PROPERTY_OWNERSHIP: "Ownership document",
  LAND_TITLE: "Land title",
  OCCUPANCY_PERMIT: "Occupancy permit",
  VEHICLE_REGISTRATION: "Vehicle registration",
  OTHER: "Other",
};

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AgentListingMediaPanel({
  listingId,
  status,
  media,
}: {
  listingId: string;
  status: string;
  media: AgentListingMediaItem[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<AgentListingMediaItem["kind"]>("PHOTO");
  const [documentType, setDocumentType] = useState("PROPERTY_OWNERSHIP");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const canEdit = status === "PENDING" || status === "REJECTED";
  const photos = media.filter((item) => item.kind === "PHOTO");
  const documents = media.filter((item) => item.kind === "DOCUMENT");

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("kind", kind);
    if (kind === "DOCUMENT") data.set("documentType", documentType);

    try {
      const response = await fetch(
        `/api/agent/listings/${encodeURIComponent(listingId)}/media`,
        { method: "POST", body: data },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to upload this file.");
        return;
      }
      form.reset();
      setMessage("File uploaded.");
      router.refresh();
    } catch {
      setMessage("Connection error. The file was not uploaded.");
    } finally {
      setBusy(false);
    }
  }

  const fileHref = (item: AgentListingMediaItem) =>
    `/api/agent/listings/${encodeURIComponent(listingId)}/media/${encodeURIComponent(item.id)}`;

  return (
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-slate-900">Photos and property documents</h2>
      {canEdit ? (
        <form
          className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end"
          onSubmit={upload}
        >
          <label className="text-xs font-semibold text-slate-600">
            File type
            <select
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
              onChange={(event) =>
                setKind(event.target.value as AgentListingMediaItem["kind"])
              }
              value={kind}
            >
              <option value="PHOTO">Photo</option>
              <option value="DOCUMENT">Property document (PDF)</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Choose file
            <input
              accept={
                kind === "PHOTO"
                  ? "image/jpeg,image/png,image/webp"
                  : "application/pdf"
              }
              className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-300 bg-white text-sm font-normal text-slate-600 file:mr-3 file:h-10 file:border-0 file:bg-blue-50 file:px-3 file:text-xs file:font-semibold file:text-[#073b70]"
              name="file"
              required
              type="file"
            />
          </label>
          {kind === "DOCUMENT" ? (
            <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
              Document type
              <select
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
                onChange={(event) => setDocumentType(event.target.value)}
                value={documentType}
              >
                {Object.entries(documentTypeLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
            disabled={busy}
            type="submit"
          >
            {busy ? "Uploading…" : "Upload"}
          </button>
          <p className="text-xs leading-5 text-slate-500 sm:col-span-3">
            JPEG, PNG, or WebP photos up to 5 MB; PDF documents up to 10 MB.
            Files are reviewed by ILS and cannot be changed after approval.
          </p>
        </form>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          Files cannot be changed after the listing has been approved or closed.
        </p>
      )}
      {message ? (
        <p aria-live="polite" className="mt-3 text-sm text-slate-600" role="status">
          {message}
        </p>
      ) : null}

      <div className="mt-6">
        <h3 className="text-sm font-bold text-slate-800">Listing photos</h3>
        {photos.length ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {photos.map((item) => (
              <li className="overflow-hidden rounded-xl border border-slate-200" key={item.id}>
                <a className="relative block h-36 bg-slate-100" href={fileHref(item)} rel="noreferrer" target="_blank">
                  <Image
                    alt={item.fileName}
                    className="object-cover"
                    fill
                    sizes="(max-width: 640px) 100vw, 33vw"
                    src={fileHref(item)}
                    unoptimized
                  />
                </a>
                <p className="truncate p-3 text-xs font-semibold text-slate-700">
                  {item.fileName} · {formatBytes(item.size)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No uploaded photos.</p>
        )}
      </div>

      <div className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="text-sm font-bold text-slate-800">Property documents</h3>
        {documents.length ? (
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {documents.map((item) => (
              <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-3" key={item.id}>
                <div className="min-w-0">
                  <a className="block truncate text-sm font-semibold text-[#1768ac] hover:underline" href={fileHref(item)}>
                    {item.fileName}
                  </a>
                  <span className="text-xs text-slate-500">
                    {documentTypeLabels[item.documentType ?? "OTHER"]} · PDF · {formatBytes(item.size)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No property documents uploaded.</p>
        )}
      </div>
    </section>
  );
}
