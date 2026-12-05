"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function KycControlActions({
  kycId,
  status,
}: {
  kycId: string;
  status: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [legalBasis, setLegalBasis] = useState("");
  const [confirmLegalBasis, setConfirmLegalBasis] = useState(false);
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function updateStatus(nextStatus: "BLOCKED" | "PENDING") {
    const reason = note.trim();
    if (reason.length < 5) {
      setMessage("Enter a control reason of at least 5 characters.");
      return;
    }

    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(`/api/admin/kyc/${encodeURIComponent(kycId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, notes: reason }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this KYC record.");
        return;
      }
      setNote("");
      setMessage(
        nextStatus === "BLOCKED"
          ? "KYC record blocked."
          : "KYC record reopened for review.",
      );
      router.refresh();
    } catch {
      setMessage("Connection error. The KYC record was not updated.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteRecord() {
    const reason = legalBasis.trim();
    if (reason.length < 10 || !confirmLegalBasis) {
      setMessage(
        "Enter the legal basis and confirm that deletion is authorized.",
      );
      return;
    }
    if (
      !window.confirm(
        "Permanently delete this KYC record and all its uploaded identity files?",
      )
    ) {
      return;
    }

    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch(`/api/admin/kyc/${encodeURIComponent(kycId)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalBasis: reason,
          confirmLegalBasis: true,
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to delete this KYC record.");
        return;
      }
      router.push("/admin/kyc?section=control");
    } catch {
      setMessage("Connection error. The KYC record was not deleted.");
    } finally {
      setIsSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700";

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm leading-6 text-slate-600">
          Blocking prevents new identity documents from being submitted.
          Reopening returns the record to pending review.
        </p>
        <label className="mt-3 block text-xs font-semibold text-slate-600">
          Control reason
          <textarea
            className={`${inputClass} min-h-20 font-normal`}
            maxLength={500}
            onChange={(event) => setNote(event.target.value)}
            value={note}
          />
        </label>
        <button
          className="mt-3 w-full rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={isSaving}
          onClick={() =>
            void updateStatus(status === "BLOCKED" ? "PENDING" : "BLOCKED")
          }
          type="button"
        >
          {isSaving
            ? "Saving…"
            : status === "BLOCKED"
              ? "Reopen for review"
              : "Block KYC record"}
        </button>
      </div>

      <div className="border-t border-red-100 pt-4">
        <h3 className="text-sm font-bold text-red-800">Permanent deletion</h3>
        <p className="mt-1 text-xs leading-5 text-slate-600">
          This permanently removes the KYC record and uploaded files. Continue
          only when the legal basis and retention requirements authorize it.
        </p>
        <label className="mt-3 block text-xs font-semibold text-slate-600">
          Legal basis and reason
          <textarea
            className={`${inputClass} min-h-20 font-normal`}
            maxLength={500}
            onChange={(event) => setLegalBasis(event.target.value)}
            value={legalBasis}
          />
        </label>
        <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-700">
          <input
            checked={confirmLegalBasis}
            className="mt-1"
            onChange={(event) => setConfirmLegalBasis(event.target.checked)}
            type="checkbox"
          />
          I confirm that deletion is authorized under the applicable retention
          policy.
        </label>
        <button
          className="mt-3 w-full rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-60"
          disabled={isSaving}
          onClick={() => void deleteRecord()}
          type="button"
        >
          {isSaving ? "Processing…" : "Delete KYC record and files"}
        </button>
      </div>

      {message ? (
        <p aria-live="polite" className="text-sm text-slate-700" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
