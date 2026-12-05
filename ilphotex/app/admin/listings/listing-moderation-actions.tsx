"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ListingStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED"
  | "SOLD"
  | "RENTED"
  | "EXPIRED";
type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

const actionLabels: Record<ReviewStatus, string> = {
  PENDING: "Send to review",
  APPROVED: "Approve",
  REJECTED: "Reject",
  SUSPENDED: "Suspend",
};

function allowedActions(status: ListingStatus): ReviewStatus[] {
  if (status === "PENDING") return ["APPROVED", "REJECTED"];
  if (status === "APPROVED") return ["SUSPENDED"];
  if (status === "REJECTED") return ["PENDING"];
  if (status === "SUSPENDED") return ["APPROVED"];
  return [];
}

export default function ListingModerationActions({
  listingId,
  status,
}: {
  listingId: string;
  status: ListingStatus;
}) {
  const router = useRouter();
  const [selectedAction, setSelectedAction] = useState<ReviewStatus | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const actions = allowedActions(status);

  async function submitAction(nextStatus: ReviewStatus) {
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/admin/listings/${encodeURIComponent(listingId)}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus, reason }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this listing.");
        return;
      }

      setSelectedAction(null);
      setReason("");
      router.refresh();
    } catch {
      setMessage("A connection error occurred. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {actions.map((action) => {
          const needsReason = action === "REJECTED" || action === "SUSPENDED";
          return (
            <button
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100 disabled:opacity-60 ${
                action === "APPROVED"
                  ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : action === "REJECTED"
                    ? "bg-red-50 text-red-700 hover:bg-red-100"
                    : action === "SUSPENDED"
                      ? "bg-violet-50 text-violet-700 hover:bg-violet-100"
                      : "bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
              disabled={isSubmitting}
              key={action}
              onClick={() => {
                setMessage("");
                if (needsReason) {
                  setSelectedAction(action);
                } else {
                  void submitAction(action);
                }
              }}
              type="button"
            >
              {isSubmitting && selectedAction === action
                ? "Saving…"
                : actionLabels[action]}
            </button>
          );
        })}
      </div>

      {selectedAction ? (
        <form
          className="max-w-xs rounded-lg border border-slate-200 bg-slate-50 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitAction(selectedAction);
          }}
        >
          <label
            className="mb-1.5 block text-xs font-semibold text-slate-700"
            htmlFor={`listing-reason-${listingId}`}
          >
            Reason for {actionLabels[selectedAction].toLowerCase()}
          </label>
          <textarea
            className="min-h-16 w-full rounded-md border border-slate-300 bg-white p-2 text-xs outline-none focus:border-[#1768ac] focus:ring-2 focus:ring-blue-100"
            id={`listing-reason-${listingId}`}
            maxLength={500}
            minLength={5}
            onChange={(event) => setReason(event.target.value)}
            required
            value={reason}
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              className="rounded-md bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
              disabled={isSubmitting}
              onClick={() => {
                setSelectedAction(null);
                setReason("");
              }}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-[#073b70] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0b4d8c] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:opacity-60"
              disabled={isSubmitting}
              type="submit"
            >
              Confirm
            </button>
          </div>
        </form>
      ) : null}
      {message ? (
        <p aria-live="polite" className="text-xs text-red-700" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
