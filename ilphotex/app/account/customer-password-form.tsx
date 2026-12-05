"use client";

import { useState, type FormEvent } from "react";

export default function CustomerPasswordForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = data.get("currentPassword")?.toString() ?? "";
    const newPassword = data.get("newPassword")?.toString() ?? "";
    const confirmPassword = data.get("confirmPassword")?.toString() ?? "";
    setMessage("");
    if (newPassword !== confirmPassword) {
      setMessage("The new passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/customer/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not change your password.");
      form.reset();
      setMessage("Password updated. Other active sessions were signed out.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h2 className="text-base font-bold text-slate-900">Change password</h2>
      <p className="mt-1 text-xs text-slate-500">Use at least 12 characters with uppercase, lowercase, and a number.</p>
      <div className="mt-4 grid gap-4">
        <label className="text-xs font-semibold text-slate-600">
          Current password
          <input autoComplete="current-password" className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal" minLength={1} name="currentPassword" required type="password" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          New password
          <input autoComplete="new-password" className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal" maxLength={128} minLength={12} name="newPassword" required type="password" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Confirm new password
          <input autoComplete="new-password" className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal" maxLength={128} minLength={12} name="confirmPassword" required type="password" />
        </label>
      </div>
      {message ? <p aria-live="polite" className={`mt-4 text-sm ${message.startsWith("Password updated") ? "text-emerald-700" : "text-red-700"}`} role="status">{message}</p> : null}
      <button className="mt-5 rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60" disabled={busy} type="submit">{busy ? "Updating…" : "Update password"}</button>
    </form>
  );
}
