"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import LocationMapPicker from "@/app/agent/location-map-picker";

const fieldClass = "mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal";

function Feedback({ message }: { message: string }) {
  return message ? <p aria-live="polite" className="mt-3 text-sm text-slate-700" role="status">{message}</p> : null;
}

export function SellerSupportForm({
  listingOptions,
  connectAgent = false,
}: {
  listingOptions: { id: string; title: string }[];
  connectAgent?: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/seller/support", { method: "POST", body: data });
      const result: { error?: string; reference?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to submit your support request.");
        return;
      }
      form.reset();
      setMessage(result.reference ? `Support request ${result.reference} created.` : "Support request created.");
      router.refresh();
    } catch {
      setMessage("Connection error. Your support request was not submitted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Create a support request</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">Subject
          <input className={fieldClass} defaultValue={connectAgent ? "Request to be connected with an Agent" : ""} maxLength={150} minLength={5} name="subject" required />
        </label>
        <label className="text-xs font-semibold text-slate-600">Category
          <select className={fieldClass} defaultValue="ACCOUNT" name="category">
            <option value="PRODUCT">Product or listing</option><option value="PAYMENT">Payment</option><option value="ACCOUNT">Account</option><option value="OTHER">Other</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Related product (optional)
          <select className={fieldClass} defaultValue="" name="listingId">
            <option value="">No product selected</option>
            {listingOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Describe the issue
          <textarea className="mt-1 min-h-32 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal" defaultValue={connectAgent ? "Please connect me with an Agent so I can use Agent Messages and voice/video calls." : ""} maxLength={4000} minLength={10} name="message" required />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Attachments (optional)
          <input accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" className={`${fieldClass} h-auto py-2`} multiple name="attachments" type="file" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Up to 5 PDF or image files; 4 MB per file and 10 MB total.</span>
        </label>
      </div>
      <Feedback message={message} />
      <div className="mt-4 flex justify-end">
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Sending…" : "Send request"}</button>
      </div>
    </form>
  );
}

export function SellerReplyForm({ threadId }: { threadId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/seller/support/${encodeURIComponent(threadId)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: data.get("message") }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to send your reply.");
        return;
      }
      form.reset();
      router.refresh();
    } catch {
      setMessage("Connection error. Your reply was not sent.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="mt-5 border-t border-slate-100 pt-4" onSubmit={submit}>
      <label className="block text-xs font-semibold text-slate-600">Reply
        <textarea className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 p-3 text-sm" maxLength={4000} minLength={1} name="message" required />
      </label>
      <Feedback message={message} />
      <div className="mt-3 flex justify-end"><button className="rounded-lg bg-[#073b70] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Sending…" : "Send reply"}</button></div>
    </form>
  );
}

export function SellerProfileForm({
  section,
  initial,
}: {
  section: "personal" | "location";
  initial: {
    name: string;
    email: string;
    phone: string;
    country: string;
    province: string;
    district: string;
    sector: string;
    cell: string;
    village: string;
    latitude: number | null;
    longitude: number | null;
  };
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [point, setPoint] = useState<[number, number] | null>(
    initial.latitude === null || initial.longitude === null
      ? null
      : [initial.latitude, initial.longitude],
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const data = new FormData(event.currentTarget);
    const text = (key: string, fallback: string) =>
      data.has(key) ? data.get(key)?.toString().trim() ?? "" : fallback;
    try {
      const response = await fetch("/api/seller/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: text("name", initial.name),
          phone: text("phone", initial.phone),
          country: text("country", initial.country),
          province: text("province", initial.province),
          district: text("district", initial.district),
          sector: text("sector", initial.sector),
          cell: text("cell", initial.cell),
          village: text("village", initial.village),
          latitude: point?.[0] ?? null,
          longitude: point?.[1] ?? null,
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to save profile changes.");
        return;
      }
      setMessage("Profile updated.");
      router.refresh();
    } catch {
      setMessage("Connection error. Profile changes were not saved.");
    } finally {
      setBusy(false);
    }
  }
  const fields = section === "personal"
    ? [
        ["name", "Full name", initial.name, true],
        ["phone", "Phone number", initial.phone, false],
      ] as const
    : [
        ["country", "Country", initial.country, false],
        ["province", "Province", initial.province, false],
        ["district", "District", initial.district, false],
        ["sector", "Sector", initial.sector, false],
        ["cell", "Cell", initial.cell, false],
        ["village", "Village", initial.village, false],
      ] as const;
  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">{section === "personal" ? "Personal information" : "Address and location"}</h3>
      <p className="mt-1 text-xs text-slate-500">{section === "personal" ? "Email and verified identity details are protected. Contact ILS to correct identity information." : "Update the address saved to your Seller profile."}</p>
      {section === "personal" ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Email address: {initial.email || "Not provided"} · Contact ILS to change it.</p>
      ) : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {fields.map(([name, label, value, required]) => (
          <label className="text-xs font-semibold text-slate-600" key={name}>{label}
            <input className={fieldClass} defaultValue={value} maxLength={name === "phone" ? 32 : 100} minLength={name === "name" ? 2 : undefined} name={name} required={required} />
          </label>
        ))}
      </div>
      {section === "location" ? <div className="mt-5">
        <h4 className="text-sm font-bold text-slate-800">Map location</h4>
        <LocationMapPicker latitude={point?.[0] ?? null} longitude={point?.[1] ?? null} onChange={setPoint} />
        {point ? <p className="mt-2 text-xs text-slate-500">Coordinates: {point[0].toFixed(6)}, {point[1].toFixed(6)}</p> : null}
      </div> : null}
      <Feedback message={message} />
      <div className="mt-4 flex justify-end"><button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Saving…" : "Save profile"}</button></div>
    </form>
  );
}

export function SellerPasswordForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/seller/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to change your password.");
        return;
      }
      form.reset();
      setMessage("Password changed. Other active sessions were signed out.");
      router.refresh();
    } catch {
      setMessage("Connection error. Password was not changed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Change password</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">Current password<input autoComplete="current-password" className={fieldClass} name="currentPassword" required type="password" /></label>
        <label className="text-xs font-semibold text-slate-600">New password<input autoComplete="new-password" className={fieldClass} minLength={12} name="newPassword" required type="password" /></label>
      </div>
      <p className="mt-2 text-xs text-slate-500">Use at least 12 characters with uppercase, lowercase, and a number.</p>
      <Feedback message={message} />
      <div className="mt-4 flex justify-end"><button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Updating…" : "Update password"}</button></div>
    </form>
  );
}

const preferenceFields = [
  ["productUpdates", "Product approval and status updates"],
  ["paymentUpdates", "Listing payment updates"],
  ["inquiryUpdates", "New customer inquiries"],
  ["agentUpdates", "Messages from your Agent"],
  ["supportReplies", "Support replies"],
] as const;
type PreferenceKey = (typeof preferenceFields)[number][0];

export function SellerNotificationPreferencesForm({ initial }: { initial: Partial<Record<PreferenceKey, boolean>> }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const data = new FormData(event.currentTarget);
    const preferences = Object.fromEntries(preferenceFields.map(([key]) => [key, data.has(key)]));
    try {
      const response = await fetch("/api/seller/notifications/preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(preferences) });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to save notification preferences.");
        return;
      }
      setMessage("Notification preferences saved.");
      router.refresh();
    } catch {
      setMessage("Connection error. Preferences were not saved.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Notification preferences</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {preferenceFields.map(([key, label]) => (
          <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm text-slate-700" key={key}>
            <input className="size-4 accent-[#1768ac]" defaultChecked={initial[key] ?? true} name={key} type="checkbox" />
            {label}
          </label>
        ))}
      </div>
      <Feedback message={message} />
      <div className="mt-4 flex justify-end"><button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{busy ? "Saving…" : "Save preferences"}</button></div>
    </form>
  );
}

export function SellerProfilePhotoUpload({ initialUrl }: { initialUrl: string | null }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0];
    if (!file) {
      setMessage("Choose a profile photo.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage("The profile photo must be 2 MB or smaller.");
      return;
    }
    setBusy(true);
    setMessage("");
    const data = new FormData();
    data.set("file", file);
    try {
      const response = await fetch("/api/seller/profile-photo", { method: "POST", body: data });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to upload the profile photo.");
        return;
      }
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setPreviewUrl(null);
      if (inputRef.current) inputRef.current.value = "";
      setMessage("Profile photo updated.");
      router.refresh();
    } catch {
      setMessage("Connection error. Profile photo was not uploaded.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Profile photo</h3>
      <p className="mt-1 text-xs text-slate-500">Upload JPEG, PNG, or WebP up to 2 MB.</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Image alt="Seller profile" className="size-24 rounded-full border border-slate-200 object-cover" height={96} src={previewUrl ?? initialUrl ?? "/ils-rwanda-logo.png"} unoptimized width={96} />
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">Choose photo
          <input accept="image/jpeg,image/png,image/webp" className={`${fieldClass} h-auto py-2`} onChange={(event) => {
            if (previewRef.current) URL.revokeObjectURL(previewRef.current);
            previewRef.current = event.target.files?.[0] ? URL.createObjectURL(event.target.files[0]) : null;
            setPreviewUrl(previewRef.current);
            setMessage("");
          }} ref={inputRef} required type="file" />
        </label>
      </div>
      <Feedback message={message} />
      <div className="mt-4 flex justify-end"><button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy || !previewUrl} type="submit">{busy ? "Uploading…" : "Upload photo"}</button></div>
    </form>
  );
}

export function SellerListingPaymentForm({
  listings,
  methods,
  saleFee,
  rentalFee,
}: {
  listings: { id: string; title: string; listingType: string }[];
  methods: string[];
  saleFee: number;
  rentalFee: number;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/seller/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId: data.get("listingId"),
          method: data.get("method"),
          reference: data.get("reference"),
        }),
      });
      const result: { error?: string; reference?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to submit payment for review.");
        return;
      }
      form.reset();
      setMessage(result.reference ? `Payment ${result.reference} is awaiting ILS review.` : "Payment is awaiting ILS review.");
      router.refresh();
    } catch {
      setMessage("Connection error. Payment details were not submitted.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Submit a listing fee payment</h3>
      <p className="mt-1 text-xs text-slate-500">Sale fee RWF {saleFee.toLocaleString("en-RW")} · rental fee RWF {rentalFee.toLocaleString("en-RW")}. A reference is required; ILS verifies every submission before marking it paid.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-xs font-semibold text-slate-600">Product
          <select className={fieldClass} defaultValue="" name="listingId" required>
            <option disabled value="">Choose product</option>
            {listings.map((item) => <option key={item.id} value={item.id}>{item.title} · RWF {(item.listingType === "SALE" ? saleFee : rentalFee).toLocaleString("en-RW")}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Payment method
          <select className={fieldClass} defaultValue="" name="method" required>
            <option disabled value="">Choose method</option>
            {methods.map((method) => <option key={method} value={method}>{method.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Payment reference
          <input className={fieldClass} maxLength={120} minLength={3} name="reference" required />
        </label>
      </div>
      <Feedback message={message} />
      <div className="mt-4 flex justify-end"><button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy || !listings.length || !methods.length} type="submit">{busy ? "Submitting…" : "Submit for verification"}</button></div>
    </form>
  );
}

export function SellerSessionList({
  sessions,
}: {
  sessions: { id: string; createdAt: string; current: boolean }[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  async function revoke(id: string) {
    setMessage("");
    setBusyId(id);
    try {
      const response = await fetch(`/api/seller/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to end this session.");
        return;
      }
      setMessage("Session ended.");
      router.refresh();
    } catch {
      setMessage("Connection error. Session was not ended.");
    } finally {
      setBusyId("");
    }
  }
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h3 className="text-base font-bold text-slate-900">Login sessions</h3>
      <ul className="mt-4 divide-y divide-slate-100">
        {sessions.map((session) => (
          <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={session.id}>
            <div>
              <p className="text-sm font-semibold text-slate-800">{session.current ? "This session" : "Signed-in session"}</p>
              <time className="text-xs text-slate-500" dateTime={session.createdAt}>{new Date(session.createdAt).toLocaleString()}</time>
            </div>
            {session.current ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Current</span> : <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-60" disabled={busyId === session.id} onClick={() => void revoke(session.id)} type="button">{busyId === session.id ? "Ending…" : "End session"}</button>}
          </li>
        ))}
      </ul>
      <Feedback message={message} />
    </section>
  );
}
