"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";

type AgentProfileFields = {
  name: string;
  phone: string;
};

const fieldClass =
  "mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal";

export function AgentProfileForm({ initial }: { initial: AgentProfileFields }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formData = new FormData(event.currentTarget);
    const payload = Object.fromEntries(
      ["name", "phone"].map((key) => [
        key,
        formData.get(key)?.toString() ?? "",
      ]),
    );
    try {
      const response = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update your profile.");
        return;
      }
      setMessage("Profile saved.");
      router.refresh();
      window.setTimeout(() => setMessage(""), 3000);
    } catch {
      setMessage("Connection error. Your profile was not updated.");
    } finally {
      setBusy(false);
    }
  }

  const fields: { name: keyof AgentProfileFields; label: string; required?: boolean; max?: number }[] = [
    { name: "name", label: "Full name", required: true, max: 100 },
    { name: "phone", label: "Phone number", max: 32 },
  ];

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Update name and phone number</h3>
      <p className="mt-1 text-xs text-slate-500">
        Profile photos are uploaded separately. Other profile details require Super Admin approval.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <label className="text-xs font-semibold text-slate-600" key={field.name}>
            {field.label}
            <input
              className={fieldClass}
              defaultValue={initial[field.name]}
              maxLength={field.max}
              minLength={field.required ? 2 : undefined}
              name={field.name}
              required={field.required}
              type="text"
            />
          </label>
        ))}
      </div>
      {message ? (
        <p aria-live="polite" className={`mt-4 text-sm ${message.includes("error") || message.startsWith("Unable") ? "text-red-700" : "text-emerald-700"}`} role="status">
          {message}
        </p>
      ) : null}
      <div className="mt-4 flex justify-end">
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
          {busy ? "Saving…" : "Save profile"}
        </button>
      </div>
    </form>
  );
}

export function AgentProfilePhotoUpload({
  initialUrl,
}: {
  initialUrl: string | null;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setMessage("Choose a profile photo to upload.");
      return;
    }
    setMessage("");
    setBusy(true);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const response = await fetch("/api/agent/profile-photo", {
        method: "POST",
        body: formData,
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to upload your profile photo.");
        return;
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setPreviewUrl(null);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setMessage("Profile photo uploaded.");
      router.refresh();
    } catch {
      setMessage("Connection error. Your profile photo was not uploaded.");
    } finally {
      setBusy(false);
    }
  }

  const imageSource = previewUrl ?? initialUrl;

  return (
    <form
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      onSubmit={upload}
    >
      <h3 className="text-base font-bold text-slate-900">Upload profile photo</h3>
      <p className="mt-1 text-xs text-slate-500">
        Choose a JPEG, PNG, or WebP image up to 2 MB.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-5">
        <div className="flex size-28 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
          {imageSource ? (
            <Image
              alt="Agent profile photo"
              className="size-full object-cover"
              height={112}
              src={imageSource}
              unoptimized
              width={112}
            />
          ) : (
            <span className="text-xs text-slate-500">No photo</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <label className="block text-xs font-semibold text-slate-600">
            Choose photo
            <input
              accept="image/jpeg,image/png,image/webp"
              className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-300 bg-white text-sm text-slate-600 file:mr-3 file:h-10 file:border-0 file:bg-blue-50 file:px-3 file:text-xs file:font-semibold file:text-[#073b70]"
              ref={inputRef}
              onChange={(event) => {
                setMessage("");
                const nextFile = event.target.files?.[0] ?? null;
                if (previewUrlRef.current) {
                  URL.revokeObjectURL(previewUrlRef.current);
                }
                const nextUrl = nextFile ? URL.createObjectURL(nextFile) : null;
                previewUrlRef.current = nextUrl;
                setPreviewUrl(nextUrl);
                setFile(nextFile);
              }}
              required
              type="file"
            />
          </label>
        </div>
      </div>
      {message ? (
        <p aria-live="polite" className="mt-4 text-sm text-slate-700" role="status">
          {message}
        </p>
      ) : null}
      <div className="mt-4 flex justify-end">
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          disabled={busy || !file}
          type="submit"
        >
          {busy ? "Uploading…" : "Upload photo"}
        </button>
      </div>
    </form>
  );
}

const preferenceFields = [
  ["assignments", "New seller assignments"],
  ["inquiries", "Customer inquiries"],
  ["listings", "Listing approval updates"],
  ["deals", "Deal status updates"],
  ["commissions", "Commission updates"],
  ["support", "Support replies"],
] as const;
type PreferenceKey = (typeof preferenceFields)[number][0];

export function AgentNotificationPreferencesForm({
  initial,
}: {
  initial: Partial<Record<PreferenceKey, boolean>>;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formData = new FormData(event.currentTarget);
    const notificationPreferences = Object.fromEntries(
      preferenceFields.map(([key]) => [key, formData.has(key)]),
    );
    try {
      const response = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationPreferences }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to save notification preferences.");
        return;
      }
      setMessage("Notification preferences saved.");
      router.refresh();
      window.setTimeout(() => setMessage(""), 3000);
    } catch {
      setMessage("Connection error. Preferences were not updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Notification preferences</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {preferenceFields.map(([key, label]) => (
          <label className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700" key={key}>
            <input
              className="size-4 accent-[#1768ac]"
              defaultChecked={initial[key] ?? true}
              name={key}
              type="checkbox"
            />
            {label}
          </label>
        ))}
      </div>
      {message ? <p aria-live="polite" className="mt-4 text-sm text-slate-600" role="status">{message}</p> : null}
      <div className="mt-4 flex justify-end">
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
          {busy ? "Saving…" : "Save preferences"}
        </button>
      </div>
    </form>
  );
}

export function AgentPasswordForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = data.get("currentPassword")?.toString() ?? "";
    const newPassword = data.get("newPassword")?.toString() ?? "";
    const confirmPassword = data.get("confirmPassword")?.toString() ?? "";
    if (newPassword !== confirmPassword) {
      setMessage("New password and confirmation do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/agent/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to change your password.");
        return;
      }
      form.reset();
      setMessage("Password changed. Other active sessions were signed out.");
      window.setTimeout(() => setMessage(""), 4000);
    } catch {
      setMessage("Connection error. Your password was not changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" onSubmit={submit}>
      <h3 className="text-base font-bold text-slate-900">Change password</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {[
          ["currentPassword", "Current password", 1],
          ["newPassword", "New password", 12],
          ["confirmPassword", "Confirm new password", 12],
        ].map(([name, label, minLength]) => (
          <label className="text-xs font-semibold text-slate-600" key={name}>
            {label}
            <input
              autoComplete={name === "currentPassword" ? "current-password" : "new-password"}
              className={fieldClass}
              minLength={Number(minLength)}
              name={String(name)}
              required
              type="password"
            />
          </label>
        ))}
      </div>
      {message ? <p aria-live="polite" className="mt-4 text-sm text-slate-600" role="status">{message}</p> : null}
      <div className="mt-4 flex justify-end">
        <button className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
          {busy ? "Updating…" : "Change password"}
        </button>
      </div>
    </form>
  );
}

export function AgentSessionRevokeButton({ sessionId, isCurrent }: { sessionId: string; isCurrent: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function revoke() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/agent/sessions/${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to revoke this session.");
        return;
      }
      setMessage("Session revoked.");
      router.refresh();
    } catch {
      setMessage("Connection error. Session was not revoked.");
    } finally {
      setBusy(false);
    }
  }

  return isCurrent ? (
    <span className="text-xs font-semibold text-emerald-700">Current session</span>
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <button
        className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
        disabled={busy}
        onClick={() => void revoke()}
        type="button"
      >
        {busy ? "Revoking…" : "Revoke"}
      </button>
      {message ? <span aria-live="polite" className="text-xs text-slate-600" role="status">{message}</span> : null}
    </div>
  );
}

type AgentMfaStatus = {
  enabled: boolean;
  encryptionReady: boolean;
};

type AgentMfaEnrollment = {
  secret: string;
  otpauthUrl: string;
};

export function AgentTwoFactorForm() {
  const [status, setStatus] = useState<AgentMfaStatus | null>(null);
  const [enrollment, setEnrollment] = useState<AgentMfaEnrollment | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/agent/mfa", { cache: "no-store" })
      .then(async (response) => {
        const result: AgentMfaStatus & { error?: string } = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Unable to load MFA status.");
        if (active) setStatus(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setIsError(true);
          setMessage(error instanceof Error ? error.message : "Unable to load MFA status.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setIsError(false);
    const action = enrollment
      ? "verify-enrollment"
      : status?.enabled
        ? "disable"
        : "start-enrollment";
    try {
      const response = await fetch("/api/agent/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action !== "verify-enrollment" ? { currentPassword } : {}),
          ...(action !== "start-enrollment" ? { code } : {}),
        }),
      });
      const result: {
        error?: string;
        enabled?: boolean;
        secret?: string;
        otpauthUrl?: string;
      } = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Unable to update two-factor authentication.");

      if (action === "start-enrollment") {
        if (!result.secret || !result.otpauthUrl) {
          throw new Error("Authenticator setup response was incomplete.");
        }
        setEnrollment({ secret: result.secret, otpauthUrl: result.otpauthUrl });
        setCurrentPassword("");
        setCode("");
        return;
      }

      setStatus((current) =>
        current ? { ...current, enabled: Boolean(result.enabled) } : current,
      );
      setEnrollment(null);
      setCurrentPassword("");
      setCode("");
      setMessage(
        result.enabled
          ? "Two-factor authentication enabled. Other sessions were signed out."
          : "Two-factor authentication disabled. Other sessions were signed out.",
      );
      window.setTimeout(() => setMessage(""), 3000);
    } catch (error) {
      setIsError(true);
      setMessage(
        error instanceof Error
          ? error.message
          : "Connection error. Security settings were not changed.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!status) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm sm:p-6">
        {message || "Loading security settings…"}
      </section>
    );
  }

  return (
    <form
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      onSubmit={submit}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Two-factor authentication
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            {status.enabled
              ? "Authenticator verification is required when you sign in."
              : "Protect your Agent account with a time-based code from an authenticator app."}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            status.enabled
              ? "bg-emerald-100 text-emerald-800"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {status.enabled ? "Enabled" : "Disabled"}
        </span>
      </div>

      {!status.encryptionReady ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Set the AGENT_MFA_ENCRYPTION_KEY deployment secret before changing
          authenticator settings.
        </p>
      ) : null}

      {enrollment ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="mx-auto rounded-xl border border-slate-200 p-3">
            <QRCodeSVG value={enrollment.otpauthUrl} size={176} level="M" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-800">
              Scan with an authenticator app, then enter its six-digit code.
            </p>
            <p className="mt-3 text-xs font-semibold text-slate-500">
              Manual setup key
            </p>
            <code className="mt-1 block select-all break-all rounded-lg bg-slate-100 p-3 text-sm font-bold tracking-widest text-slate-800">
              {enrollment.secret}
            </code>
          </div>
        </div>
      ) : null}

      {(!status.enabled && !enrollment) || status.enabled ? (
        <label className="mt-5 block text-xs font-semibold text-slate-600">
          Current password
          <input
            autoComplete="current-password"
            className={fieldClass}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
            type="password"
            value={currentPassword}
          />
        </label>
      ) : null}
      {status.enabled || enrollment ? (
        <label className="mt-4 block text-xs font-semibold text-slate-600">
          Authenticator code
          <input
            autoComplete="one-time-code"
            className={`${fieldClass} text-center font-mono tracking-[0.3em]`}
            inputMode="numeric"
            maxLength={6}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            pattern="\d{6}"
            placeholder="000000"
            required
            value={code}
          />
        </label>
      ) : null}

      {message ? (
        <p
          aria-live={isError ? "assertive" : "polite"}
          className={`mt-4 text-sm ${isError ? "text-red-700" : "text-emerald-700"}`}
          role={isError ? "alert" : "status"}
        >
          {message}
        </p>
      ) : null}
      <div className="mt-5 flex justify-end">
        <button
          className={`rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${
            status.enabled
              ? "bg-red-700 hover:bg-red-800"
              : "bg-[#073b70] hover:bg-[#0b4d8c]"
          }`}
          disabled={
            busy ||
            !status.encryptionReady ||
            (!enrollment && !currentPassword) ||
            (Boolean(status.enabled || enrollment) && code.length !== 6)
          }
          type="submit"
        >
          {busy
            ? "Saving…"
            : enrollment
              ? "Verify and enable"
              : status.enabled
                ? "Disable two-factor"
                : "Set up authenticator"}
        </button>
      </div>
    </form>
  );
}
