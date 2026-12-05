"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export type DealInquiryOption = {
  id: string;
  customerName: string;
  listingTitle: string;
  listingType: "SALE" | "RENT";
  suggestedAmount: string;
};

export function DealSubmissionForm({
  inquiries,
  transactionType,
}: {
  inquiries: DealInquiryOption[];
  transactionType: "SALE" | "RENT";
}) {
  const router = useRouter();
  const availableInquiries = inquiries.filter(
    (inquiry) => inquiry.listingType === transactionType,
  );
  const [amount, setAmount] = useState(
    availableInquiries[0]?.suggestedAmount ?? "",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/agent/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerInquiryId: formData.get("customerInquiryId")?.toString() ?? "",
          amount: formData.get("amount")?.toString() ?? "",
          notes: formData.get("notes")?.toString() ?? "",
        }),
      });
      const result: { error?: string; transactionId?: string } =
        await response.json();
      if (!response.ok || !result.transactionId) {
        setMessage(result.error ?? "Unable to submit this deal.");
        return;
      }
      router.push(`/agent/deals/${encodeURIComponent(result.transactionId)}`);
      router.refresh();
    } catch {
      setMessage("Connection error. The deal was not submitted.");
    } finally {
      setBusy(false);
    }
  }

  if (!availableInquiries.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-sm text-slate-500">
        No open customer inquiries for your approved {transactionType === "SALE" ? "sale" : "rental"} listings.
      </p>
    );
  }

  return (
    <form
      className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-6"
      onSubmit={submit}
    >
      <div className="sm:col-span-2">
        <h3 className="text-base font-bold text-slate-900">Submit a deal for review</h3>
        <p className="mt-1 text-xs text-slate-500">
          ILS staff review and confirm transactions. Agents cannot complete deals or approve commission.
        </p>
      </div>
      <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
        Customer inquiry and listing
        <select
          className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
          name="customerInquiryId"
          onChange={(event) => {
            const option = availableInquiries.find(
              (inquiry) => inquiry.id === event.target.value,
            );
            if (option) setAmount(option.suggestedAmount);
          }}
          required
        >
          {availableInquiries.map((inquiry) => (
            <option key={inquiry.id} value={inquiry.id}>
              {inquiry.customerName} · {inquiry.listingTitle} · RWF {inquiry.suggestedAmount}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-600">
        Agreed amount (RWF)
        <input
          className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
          inputMode="decimal"
          max="99999999999999.99"
          min="0.01"
          name="amount"
          onChange={(event) => setAmount(event.target.value)}
          pattern="[0-9]{1,14}(\\.[0-9]{1,2})?"
          required
          step="0.01"
          type="number"
          value={amount}
        />
      </label>
      <label className="text-xs font-semibold text-slate-600">
        Notes for ILS review
        <input
          className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
          maxLength={500}
          name="notes"
          placeholder="Optional"
        />
      </label>
      {message ? (
        <p aria-live="polite" className="text-sm text-red-700 sm:col-span-2" role="alert">
          {message}
        </p>
      ) : null}
      <div className="flex justify-end sm:col-span-2">
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? "Submitting…" : "Submit for ILS review"}
        </button>
      </div>
    </form>
  );
}
