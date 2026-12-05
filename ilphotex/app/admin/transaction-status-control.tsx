"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Status = "COMPLETED" | "FAILED" | "CANCELLED";

export default function TransactionStatusControl({
  transactionId,
  status,
}: {
  transactionId: string;
  status: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<Status | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  if (status !== "PENDING") return null;

  async function update() {
    if (!target) return;
    if (target !== "COMPLETED" && reason.trim().length < 5) {
      setError("Enter a reason of at least 5 characters.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const response = await fetch(
        `/api/admin/transactions/${encodeURIComponent(transactionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: target, reason }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to update transaction.");
        return;
      }
      setTarget(null);
      router.refresh();
    } catch {
      setError("Connection error. Transaction was not updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {!target ? (
        <div className="flex flex-wrap gap-1">
          {(["COMPLETED", "FAILED", "CANCELLED"] as const).map((next) => (
            <button
              className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#1768ac] hover:bg-blue-50"
              key={next}
              onClick={() => {
                setError("");
                setReason("");
                setTarget(next);
              }}
              type="button"
            >
              {next === "COMPLETED" ? "Confirm complete" : next.toLowerCase()}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {target !== "COMPLETED" ? (
            <textarea
              aria-label="Transaction completion reason"
              className="w-full rounded-md border border-slate-300 p-2 text-xs"
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Reason (5–500 characters)"
              value={reason}
            />
          ) : null}
          <div className="flex gap-1">
            <button
              className="rounded-md bg-[#073b70] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              disabled={saving}
              onClick={() => void update()}
              type="button"
            >
              {saving ? "Saving…" : "Confirm"}
            </button>
            <button
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600"
              onClick={() => setTarget(null)}
              type="button"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error ? (
        <p aria-live="polite" className="text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
