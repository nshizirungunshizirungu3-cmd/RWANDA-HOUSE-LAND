"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function KycReviewActions({
  kycId,
  status,
}: {
  kycId: string;
  status: string;
}) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState(
    status === "BLOCKED" ? "PENDING" : status,
  );
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function saveReview() {
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(`/api/admin/kyc/${encodeURIComponent(kycId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, notes }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this KYC record.");
        return;
      }
      setMessage("KYC review saved.");
      router.refresh();
    } catch {
      setMessage("Connection error. The review was not saved.");
    } finally {
      setIsSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700";

  return (
    <div className="space-y-3">
      <label className="block text-xs font-semibold text-slate-600">
        Review decision
        <select
          className={inputClass}
          onChange={(event) => setNextStatus(event.target.value)}
          value={nextStatus}
        >
          <option value="PENDING">Pending</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </label>
      <label className="block text-xs font-semibold text-slate-600">
        Review note (required when rejecting, blocking, or reopening)
        <textarea
          className="mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal text-slate-700"
          maxLength={500}
          onChange={(event) => setNotes(event.target.value)}
          value={notes}
        />
      </label>
      {message ? (
        <p aria-live="polite" className="text-sm text-slate-700" role="status">
          {message}
        </p>
      ) : null}
      <button
        className="w-full rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
        disabled={isSaving}
        onClick={() => void saveReview()}
        type="button"
      >
        {isSaving ? "Saving…" : "Save review"}
      </button>
    </div>
  );
}
