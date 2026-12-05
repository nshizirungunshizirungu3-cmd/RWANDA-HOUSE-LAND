"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CustomerProfilePhotoForm({
  hasPhoto,
}: {
  hasPhoto: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/customer/profile-photo", {
        method: "POST",
        body: new FormData(form),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not upload the profile photo.");
      setMessage("Profile photo updated.");
      router.refresh();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not upload the profile photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-slate-900">Profile Photo</h2>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <div className="relative flex size-20 items-center justify-center overflow-hidden rounded-full bg-sky-100 text-sky-800">
          {hasPhoto ? (
            <Image alt="Your profile photo" className="object-cover" fill sizes="80px" src="/api/customer/profile-photo" unoptimized />
          ) : <span aria-hidden="true" className="text-2xl font-bold">ILS</span>}
        </div>
        <p className="max-w-sm text-xs leading-5 text-slate-500">JPEG, PNG, or WebP up to 2 MB. Your photo is stored privately with your account.</p>
      </div>
      <form className="mt-5 space-y-3" onSubmit={(event) => void submit(event)}>
        <input accept="image/jpeg,image/png,image/webp" className="block w-full rounded-lg border border-slate-300 bg-white text-sm file:mr-3 file:border-0 file:bg-sky-50 file:px-3 file:py-2.5 file:text-xs file:font-semibold file:text-sky-800" name="file" required type="file" />
        {message ? <p aria-live="polite" className={`text-sm ${message.includes("updated") ? "text-emerald-700" : "text-red-700"}`} role="status">{message}</p> : null}
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60" disabled={busy} type="submit">{busy ? "Uploading…" : "Upload photo"}</button>
      </form>
    </section>
  );
}

export function RevokeOtherCustomerSessionsButton() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function revoke() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/customer/sessions", { method: "POST" });
      const result: { error?: string; revoked?: number } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not sign out other sessions.");
      setMessage(`${result.revoked ?? 0} other session${result.revoked === 1 ? "" : "s"} signed out.`);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not sign out other sessions.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {message ? <p aria-live="polite" className="mb-3 text-sm text-slate-600" role="status">{message}</p> : null}
      <button className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60" disabled={busy} onClick={() => void revoke()} type="button">{busy ? "Signing out…" : "Sign out other sessions"}</button>
    </div>
  );
}

export function ClearCustomerHistoryButton() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function clearHistory() {
    if (!window.confirm("Clear all recently viewed listings from your account?")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/customer/recently-viewed", { method: "DELETE" });
      const result: { error?: string; deleted?: number } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not clear recently viewed listings.");
      setMessage(`${result.deleted ?? 0} recently viewed record${result.deleted === 1 ? "" : "s"} cleared.`);
      router.refresh();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not clear recently viewed listings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {message ? <p aria-live="polite" className="mb-3 text-sm text-slate-600" role="status">{message}</p> : null}
      <button className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60" disabled={busy} onClick={() => void clearHistory()} type="button">{busy ? "Clearing…" : "Clear recently viewed history"}</button>
    </div>
  );
}
