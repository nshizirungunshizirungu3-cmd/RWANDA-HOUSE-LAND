"use client";

import { useState } from "react";

export type CustomerNotificationPreferences = {
  listingUpdates: boolean;
  inquiryUpdates: boolean;
  messageUpdates: boolean;
  dealUpdates: boolean;
  accountUpdates: boolean;
};

const options: { key: keyof CustomerNotificationPreferences; label: string; description: string }[] = [
  { key: "listingUpdates", label: "Listing updates", description: "Updates to listings you have saved or contacted ILS about." },
  { key: "inquiryUpdates", label: "Inquiry updates", description: "Changes to the status or assignment of your inquiries." },
  { key: "messageUpdates", label: "New messages", description: "Replies from an Agent or ILS Support." },
  { key: "dealUpdates", label: "Deal updates", description: "Changes to your recorded purchases and rentals." },
  { key: "accountUpdates", label: "Account updates", description: "Profile and identity-verification updates." },
];

export const defaultCustomerNotificationPreferences: CustomerNotificationPreferences = {
  listingUpdates: true,
  inquiryUpdates: true,
  messageUpdates: true,
  dealUpdates: true,
  accountUpdates: true,
};

export default function CustomerNotificationPreferencesForm({
  initialPreferences,
}: {
  initialPreferences: CustomerNotificationPreferences;
}) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/customer/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save your preferences.");
      setMessage("Notification preferences saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not save your preferences.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-slate-900">Notification Preferences</h2>
      <p className="mt-1 text-xs text-slate-500">Save your preferences for the account update categories listed below.</p>
      <div className="mt-4 divide-y divide-slate-100">
        {options.map((option) => (
          <label className="flex cursor-pointer items-start gap-3 py-4" key={option.key}>
            <input
              checked={preferences[option.key]}
              className="mt-0.5 size-4 accent-sky-700"
              onChange={(event) => {
                setPreferences((current) => ({ ...current, [option.key]: event.currentTarget.checked }));
                setMessage("");
              }}
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-semibold text-slate-800">{option.label}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{option.description}</span>
            </span>
          </label>
        ))}
      </div>
      {message ? <p aria-live="polite" className={`mt-3 text-sm ${message.includes("saved") ? "text-emerald-700" : "text-red-700"}`} role="status">{message}</p> : null}
      <button className="mt-4 rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60" disabled={busy} onClick={() => void save()} type="button">{busy ? "Saving…" : "Save preferences"}</button>
    </section>
  );
}
