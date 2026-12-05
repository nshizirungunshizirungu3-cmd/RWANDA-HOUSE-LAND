"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function AgentCommissionActions({
  commissionId,
  status,
}: {
  commissionId: string;
  status: string;
}) {
  const router = useRouter();
  const [paymentNote, setPaymentNote] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status !== "PENDING" && status !== "APPROVED") return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/admin/agents/commissions/${encodeURIComponent(commissionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentNote }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to record the commission payment.");
        return;
      }
      setPaymentNote("");
      router.refresh();
    } catch {
      setMessage("Connection error. The commission payment was not recorded.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="mt-2 max-w-sm" onSubmit={submit}>
      <label className="block text-xs font-medium text-slate-600">
        Payment reason or reference
        <input
          className="mt-1 h-9 w-full rounded-md border border-slate-300 px-2.5 text-xs outline-none focus:border-[#1768ac] focus:ring-2 focus:ring-blue-100"
          maxLength={500}
          minLength={5}
          onChange={(event) => setPaymentNote(event.target.value)}
          required
          value={paymentNote}
        />
      </label>
      <button
        className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Saving…" : "Mark paid"}
      </button>
      {message ? (
        <p aria-live="polite" className="mt-1 text-xs text-red-700" role="alert">
          {message}
        </p>
      ) : null}
    </form>
  );
}
