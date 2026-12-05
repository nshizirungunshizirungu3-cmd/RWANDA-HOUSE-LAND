"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { PaymentReceivingAccount } from "@/lib/payment-settings";

const methodLabels: Record<string, string> = {
  MANUAL_CASH: "Cash",
  BANK_TRANSFER: "Bank transfer",
  MOBILE_MONEY: "Mobile money (manual check)",
  OTHER: "Other",
};

export default function ManualPaymentForm({
  methods = ["MANUAL_CASH", "BANK_TRANSFER", "MOBILE_MONEY", "OTHER"],
  receivingInstructions = "",
  receivingAccounts = [],
  receivingAccountsWarning = "",
}: {
  methods?: string[];
  receivingInstructions?: string;
  receivingAccounts?: PaymentReceivingAccount[];
  receivingAccountsWarning?: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSaving(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = Object.fromEntries(data.entries());

    try {
      const response = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to record the payment.");
        return;
      }
      form.reset();
      setMessage("Payment recorded as pending verification.");
      router.refresh();
    } catch {
      setMessage("Connection error. The payment was not recorded.");
    } finally {
      setIsSaving(false);
    }
  }

  const fieldClass =
    "mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-700";

  return (
    <details className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-5 py-4 text-sm font-bold text-[#073b70]">
        Record manual payment
      </summary>
      <form className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2" onSubmit={submit}>
        <label className="text-xs font-semibold text-slate-600">
          Payment purpose
          <select className={fieldClass} name="purpose" required>
            <option value="LISTING_SALE_FEE">Listing sale fee</option>
            <option value="LISTING_RENTAL_FEE">Listing rental fee</option>
            <option value="PROPERTY_TRANSACTION">Property transaction</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Amount (RWF)
          <input
            className={fieldClass}
            inputMode="decimal"
            name="amount"
            pattern="[0-9]{1,14}(\.[0-9]{1,2})?"
            required
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Manual method
          <select className={fieldClass} name="method" required>
            {methods.map((method) => (
              <option key={method} value={method}>
                {methodLabels[method] ?? method}
              </option>
            ))}
          </select>
        </label>
        {receivingInstructions ? (
          <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm leading-5 text-slate-700 sm:col-span-2">
            {receivingInstructions}
          </p>
        ) : null}
        {receivingAccounts.length || receivingAccountsWarning ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Configured receiving accounts
            </h3>
            {receivingAccounts.length ? (
              <ul className="mt-2 space-y-2">
                {receivingAccounts.map((account) => (
                  <li
                    className="rounded-md bg-white px-3 py-2 text-sm text-slate-700"
                    key={`${account.provider}:${account.label}`}
                  >
                    <span className="font-semibold">{account.label}</span>
                    <span className="block text-xs text-slate-500">
                      {account.provider} · {account.account}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {receivingAccountsWarning ? (
              <p className="mt-2 text-xs leading-5 text-amber-800">
                {receivingAccountsWarning}
              </p>
            ) : null}
          </div>
        ) : null}
        {!methods.length ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:col-span-2">
            No manual payment methods are enabled. Configure a method in System Settings.
          </p>
        ) : null}
        <label className="text-xs font-semibold text-slate-600">
          Payment reference
          <input className={fieldClass} maxLength={120} name="reference" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Payer marketplace ID (optional)
          <input className={fieldClass} maxLength={40} name="payerId" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Listing ID (required for listing fees)
          <input className={fieldClass} maxLength={40} name="listingId" />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
          Property transaction ID (required for transaction payment)
          <input className={fieldClass} maxLength={40} name="transactionId" />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
          Notes
          <textarea
            className="mt-1.5 min-h-20 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal text-slate-700"
            maxLength={500}
            name="notes"
          />
        </label>
        {message ? (
          <p aria-live="polite" className="text-sm text-slate-700 sm:col-span-2" role="status">
            {message}
          </p>
        ) : null}
        <div className="flex justify-end sm:col-span-2">
          <button
            className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
            disabled={isSaving || !methods.length}
            type="submit"
          >
            {isSaving ? "Saving…" : "Record payment"}
          </button>
        </div>
      </form>
    </details>
  );
}
