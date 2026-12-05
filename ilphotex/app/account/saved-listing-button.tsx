"use client";

import { useState } from "react";

export default function SavedListingButton({
  listingId,
  initialSaved,
  compact = false,
}: {
  listingId: string;
  initialSaved: boolean;
  compact?: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggleSaved() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/customer/saved-listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, saved: !saved }),
      });
      const result: { error?: string; saved?: boolean } = await response.json();
      if (!response.ok || typeof result.saved !== "boolean") {
        throw new Error(result.error ?? "Could not update your saved listings.");
      }
      setSaved(result.saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update your saved listings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        aria-label={saved ? "Remove from saved listings" : "Save listing"}
        aria-pressed={saved}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border font-semibold transition disabled:cursor-wait disabled:opacity-60 ${
          compact ? "size-10" : "px-3 py-2 text-xs"
        } ${
          saved
            ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
            : "border-sky-200 bg-white text-sky-700 hover:bg-sky-50"
        }`}
        disabled={busy}
        onClick={() => void toggleSaved()}
        type="button"
      >
        <svg
          aria-hidden="true"
          className="size-4"
          fill={saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
        </svg>
        {!compact ? (busy ? "Saving…" : saved ? "Saved" : "Save") : null}
      </button>
      {error ? <p className="mt-1 text-[11px] text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}
