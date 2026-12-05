"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type PaymentStatus = "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED";

export default function PaymentStatusControl({
  paymentId,
  status,
}: {
  paymentId: string;
  status: string;
}) {
  const router = useRouter();
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [targetStatus, setTargetStatus] = useState<PaymentStatus | null>(null);

  const choices: PaymentStatus[] =
    status === "PENDING"
      ? ["COMPLETED", "FAILED"]
      : status === "FAILED"
        ? ["PENDING", "COMPLETED"]
        : status === "COMPLETED"
          ? ["REFUNDED"]
          : [];

  async function updateStatus() {
    if (!targetStatus) return;
    if (
      (targetStatus === "FAILED" || targetStatus === "REFUNDED") &&
      reason.trim().length < 5
    ) {
      setError("Enter a reason of at least 5 characters.");
      return;
    }

    setError("");
    setIsUpdating(true);
    try {
      const response = await fetch(
        `/api/admin/payments/${encodeURIComponent(paymentId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: targetStatus, reason }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to update payment status.");
        return;
      }
      setTargetStatus(null);
      router.refresh();
    } catch {
      setError("Connection error. Payment status was not changed.");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {!targetStatus ? (
        <div className="flex flex-wrap gap-1">
          {choices.map((next) => (
            <button
              className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#1768ac] hover:bg-blue-50"
              key={next}
              onClick={() => {
                setError("");
                setReason("");
                setTargetStatus(next);
              }}
              type="button"
            >
              {next === "COMPLETED"
                ? "Verify paid"
                : next === "REFUNDED"
                  ? "Refund"
                  : next === "FAILED"
                    ? "Mark failed"
                    : "Reopen"}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {targetStatus === "FAILED" || targetStatus === "REFUNDED" ? (
            <textarea
              aria-label="Reason for payment status change"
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
              disabled={isUpdating}
              onClick={() => void updateStatus()}
              type="button"
            >
              {isUpdating ? "Updating…" : "Confirm"}
            </button>
            <button
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600"
              onClick={() => setTargetStatus(null)}
              type="button"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error ? (
        <p aria-live="polite" className="mt-1 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
