"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type MediaItem = {
  id: string;
  kind: "PHOTO" | "DOCUMENT";
  documentType: string | null;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
};

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ListingMediaManager({
  listingId,
  media,
}: {
  listingId: string;
  media: MediaItem[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<MediaItem["kind"]>("PHOTO");
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function uploadMedia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsUploading(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("kind", kind);

    try {
      const response = await fetch(
        `/api/admin/listings/${encodeURIComponent(listingId)}/media`,
        { method: "POST", body: data },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to upload this file.");
        return;
      }

      form.reset();
      router.refresh();
      setMessage("File uploaded.");
    } catch {
      setMessage("A connection error occurred. The file was not uploaded.");
    } finally {
      setIsUploading(false);
    }
  }

  async function deleteMedia(item: MediaItem) {
    if (!window.confirm(`Delete "${item.fileName}" from this listing?`)) return;
    setMessage("");
    setDeletingId(item.id);

    try {
      const response = await fetch(
        `/api/admin/listings/${encodeURIComponent(listingId)}/media/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to delete this file.");
        return;
      }
      router.refresh();
    } catch {
      setMessage("A connection error occurred. The file was not deleted.");
    } finally {
      setDeletingId(null);
    }
  }

  const photos = media.filter((item) => item.kind === "PHOTO");
  const documents = media.filter((item) => item.kind === "DOCUMENT");

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-slate-900">Photos and documents</h2>
      <form
        className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end"
        onSubmit={uploadMedia}
      >
        <label className="text-xs font-semibold text-slate-600">
          File type
          <select
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700"
            onChange={(event) => setKind(event.target.value as MediaItem["kind"])}
            value={kind}
          >
            <option value="PHOTO">Photo</option>
            <option value="DOCUMENT">Private PDF document</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Choose file
          <input
            accept={kind === "PHOTO" ? "image/jpeg,image/png,image/webp" : "application/pdf"}
            className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-300 bg-white text-sm font-normal text-slate-600 file:mr-3 file:h-10 file:border-0 file:bg-blue-50 file:px-3 file:text-xs file:font-semibold file:text-[#073b70]"
            name="file"
            required
            type="file"
          />
        </label>
        <button
          className="h-10 rounded-lg bg-[#073b70] px-4 text-sm font-semibold text-white transition hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={isUploading}
          type="submit"
        >
          {isUploading ? "Uploading…" : "Upload"}
        </button>
        <p className="text-xs leading-5 text-slate-500 sm:col-span-3">
          JPEG, PNG, or WebP photos up to 5 MB; PDF documents up to 10 MB.
          Documents are private to administrators. Total stored media is limited
          to 40 MB per listing.
        </p>
      </form>

      {message ? (
        <p
          aria-live="polite"
          className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800"
          role="status"
        >
          {message}
        </p>
      ) : null}

      <div className="mt-6">
        <h3 className="text-sm font-bold text-slate-800">Listing photos</h3>
        {photos.length ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {photos.map((item) => (
              <li
                className="overflow-hidden rounded-xl border border-slate-200"
                key={item.id}
              >
                <a
                  className="relative block h-36 bg-slate-100"
                  href={`/api/admin/listings/${encodeURIComponent(listingId)}/media/${encodeURIComponent(item.id)}`}
                  rel="noreferrer"
                  target="_blank"
                >
                  <Image
                    alt={item.fileName}
                    className="object-cover"
                    fill
                    sizes="(max-width: 640px) 100vw, 33vw"
                    src={`/api/admin/listings/${encodeURIComponent(listingId)}/media/${encodeURIComponent(item.id)}`}
                    unoptimized
                  />
                </a>
                <div className="flex items-center justify-between gap-2 p-3">
                  <p className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-slate-700">
                      {item.fileName}
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatBytes(item.size)}
                    </span>
                  </p>
                  <button
                    className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    disabled={deletingId === item.id}
                    onClick={() => deleteMedia(item)}
                    type="button"
                  >
                    {deletingId === item.id ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No uploaded photos.</p>
        )}
      </div>

      <div className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="text-sm font-bold text-slate-800">Private documents</h3>
        {documents.length ? (
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {documents.map((item) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
                key={item.id}
              >
                <div className="min-w-0">
                  <a
                    className="block truncate text-sm font-semibold text-[#1768ac] hover:underline"
                    href={`/api/admin/listings/${encodeURIComponent(listingId)}/media/${encodeURIComponent(item.id)}`}
                  >
                    {item.fileName}
                  </a>
                  <span className="text-xs text-slate-500">
                    {item.documentType?.replaceAll("_", " ") ?? "PDF document"} · PDF · {formatBytes(item.size)}
                  </span>
                </div>
                <button
                  className="rounded-md px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  disabled={deletingId === item.id}
                  onClick={() => deleteMedia(item)}
                  type="button"
                >
                  {deletingId === item.id ? "Deleting…" : "Delete"}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No private documents.</p>
        )}
      </div>
    </article>
  );
}
