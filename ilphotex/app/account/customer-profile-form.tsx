"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type CustomerProfileValues = {
  name: string;
  email: string;
  phone: string;
  country: string;
  province: string;
  district: string;
  sector: string;
  cell: string;
  village: string;
};

const personalFields = [
  { key: "name", label: "Full name", required: true, maxLength: 100 },
  { key: "email", label: "Email", required: false, maxLength: 254 },
  { key: "phone", label: "Phone", required: false, maxLength: 32 },
] as const;

const locationFields = [
  { key: "country", label: "Country" },
  { key: "province", label: "Province" },
  { key: "district", label: "District" },
  { key: "sector", label: "Sector" },
  { key: "cell", label: "Cell" },
  { key: "village", label: "Village" },
] as const;

export default function CustomerProfileForm({
  values,
  mode,
}: {
  values: CustomerProfileValues;
  mode: "personal" | "location";
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fields = mode === "personal" ? personalFields : locationFields;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch("/api/customer/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update your profile.");
      setMessage("Profile updated.");
      router.refresh();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not update your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h2 className="text-base font-bold text-slate-900">
        {mode === "personal" ? "Personal Information" : "Address & Location"}
      </h2>
      <div className={`mt-4 grid gap-4 ${mode === "personal" ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {fields.map((field) => (
          <label className="text-xs font-semibold text-slate-600" key={field.key}>
            {field.label}
            <input
              autoComplete={field.key === "email" ? "email" : field.key === "phone" ? "tel" : field.key === "name" ? "name" : "off"}
              className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
              defaultValue={values[field.key]}
              maxLength={"maxLength" in field ? field.maxLength : 100}
              name={field.key}
              required={"required" in field ? field.required : false}
              type={field.key === "email" ? "email" : field.key === "phone" ? "tel" : "text"}
            />
          </label>
        ))}
      </div>
      {message ? <p aria-live="polite" className={`mt-4 text-sm ${message === "Profile updated." ? "text-emerald-700" : "text-red-700"}`} role="status">{message}</p> : null}
      <button className="mt-5 rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0b4d8c] disabled:opacity-60" disabled={busy} type="submit">
        {busy ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
