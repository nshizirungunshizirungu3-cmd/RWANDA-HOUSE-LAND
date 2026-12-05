"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function ManualTransactionForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSaving(true);
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch("/api/admin/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to record the transaction.");
        return;
      }
      form.reset();
      setMessage("Transaction recorded as pending.");
      router.refresh();
    } catch {
      setMessage("Connection error. The transaction was not recorded.");
    } finally {
      setIsSaving(false);
    }
  }

  const fieldClass =
    "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700";

  return (
    <details className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-[#073b70]">
        Record completed sale or rental for verification
      </summary>
      <form className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2" onSubmit={submit}>
        <label className="text-xs font-semibold text-slate-600">
          Approved listing ID
          <input className={fieldClass} maxLength={40} name="listingId" required />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Customer ID (optional)
          <input className={fieldClass} maxLength={40} name="customerId" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Agreement amount (RWF)
          <input
            className={fieldClass}
            inputMode="decimal"
            name="amount"
            pattern="[0-9]{1,14}(\.[0-9]{1,2})?"
            required
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Notes
          <input className={fieldClass} maxLength={500} name="notes" />
        </label>
        {message ? (
          <p aria-live="polite" className="text-sm text-slate-700 sm:col-span-2" role="status">
            {message}
          </p>
        ) : null}
        <div className="flex justify-end sm:col-span-2">
          <button
            className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
            disabled={isSaving}
            type="submit"
          >
            {isSaving ? "Saving…" : "Record transaction"}
          </button>
        </div>
      </form>
    </details>
  );
}
