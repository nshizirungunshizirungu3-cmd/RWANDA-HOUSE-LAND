"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function CustomerStatusActions({
  customerId,
  isActive,
}: {
  customerId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function updateStatus() {
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/admin/customers/${encodeURIComponent(customerId)}/status`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !isActive }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update this customer.");
        return;
      }
      router.refresh();
    } catch {
      setMessage("Connection error. The customer status was not updated.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mt-2">
      <button
        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60 ${
          isActive
            ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
            : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
        }`}
        disabled={isSubmitting}
        onClick={() => void updateStatus()}
        type="button"
      >
        {isSubmitting
          ? "Saving…"
          : isActive
            ? "Deactivate"
            : "Activate"}
      </button>
      {message ? (
        <p aria-live="polite" className="mt-1 text-xs text-red-700" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
