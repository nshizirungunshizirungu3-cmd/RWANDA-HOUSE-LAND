"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SellerListingDeleteButton({ listingId }: { listingId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function removeListing() {
    if (!window.confirm("Delete this pending product? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/seller/listings/${encodeURIComponent(listingId)}`, { method: "DELETE" });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to delete this product.");
        return;
      }
      router.refresh();
    } catch {
      setError("Connection error. The product was not deleted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        className="rounded-lg border border-red-200 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
        disabled={busy}
        onClick={removeListing}
        type="button"
      >
        {busy ? "Deleting…" : "Delete"}
      </button>
      {error ? <span className="max-w-40 text-[11px] text-red-700" role="status">{error}</span> : null}
    </span>
  );
}
