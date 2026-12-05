"use client";

import { useState } from "react";
import type { FormEvent } from "react";

type RecoveryStep = "email" | "verify" | "password" | "complete";
type ApiResult = {
  error?: string;
  message?: string;
  challengeToken?: string;
  resetToken?: string;
};

const genericDeliveryMessage =
  "If an account exists for this email, a code has been sent. Check your inbox and spam folder.";

export default function ForgotPasswordForm() {
  const [step, setStep] = useState<RecoveryStep>("email");
  const [email, setEmail] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function requestCode() {
    setError("");
    setNotice("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result: ApiResult = await response.json();
      if (!response.ok || !result.challengeToken) {
        setError(result.error ?? "Unable to request a reset code.");
        return false;
      }
      setChallengeToken(result.challengeToken);
      setCode("");
      setNotice(result.message ?? genericDeliveryMessage);
      setStep("verify");
      return true;
    } catch {
      setError("A connection error occurred. Try again.");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await requestCode();
  }

  async function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/password-reset/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeToken, code }),
      });
      const result: ApiResult = await response.json();
      if (!response.ok || !result.resetToken) {
        setError(result.error ?? "The code is invalid or has expired.");
        return;
      }
      setResetToken(result.resetToken);
      setCode("");
      setStep("password");
    } catch {
      setError("A connection error occurred. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (
      password.length < 12 ||
      password.length > 128 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/\d/.test(password)
    ) {
      setError(
        "Use 12–128 characters, including uppercase and lowercase letters and a number.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/password-reset/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToken, password }),
      });
      const result: ApiResult = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to reset the password.");
        return;
      }
      setPassword("");
      setConfirmPassword("");
      setResetToken("");
      setStep("complete");
    } catch {
      setError("A connection error occurred. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <ol
        aria-label="Password recovery progress"
        className="mb-6 grid grid-cols-3 gap-2 text-center text-xs font-semibold"
      >
        {[
          ["email", "Email"],
          ["verify", "Verify code"],
          ["password", "New password"],
        ].map(([value, label], index) => {
          const currentIndex =
            step === "email"
              ? 0
              : step === "verify"
                ? 1
                : step === "password"
                  ? 2
                  : 3;
          const active = currentIndex === index;
          const complete = currentIndex > index;
          return (
            <li
              aria-current={active ? "step" : undefined}
              className={`rounded-lg px-2 py-2 ${
                active
                  ? "bg-[#073b70] text-white"
                  : complete
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-slate-100 text-slate-500"
              }`}
              key={value}
            >
              {label}
            </li>
          );
        })}
      </ol>

      {step === "email" ? (
        <form className="space-y-4" onSubmit={handleEmailSubmit}>
          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="reset-email"
            >
              Email address
            </label>
            <input
              autoComplete="email"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="reset-email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              required
              type="email"
              value={email}
            />
          </div>
          <button
            className="h-12 w-full rounded-lg bg-[#073b70] px-4 text-sm font-bold text-white transition hover:bg-[#0b4d8c] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Sending…" : "Next"}
          </button>
        </form>
      ) : null}

      {step === "verify" ? (
        <form className="space-y-4" onSubmit={handleVerifySubmit}>
          <p className="text-sm leading-6 text-slate-600">{notice}</p>
          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="reset-code"
            >
              Six-digit email code
            </label>
            <input
              autoComplete="one-time-code"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-center font-mono text-lg tracking-[0.35em] outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="reset-code"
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
            <p className="mt-2 text-xs text-slate-500">
              The code expires in 10 minutes and can only be used once.
            </p>
          </div>
          <button
            className="h-12 w-full rounded-lg bg-[#073b70] px-4 text-sm font-bold text-white transition hover:bg-[#0b4d8c] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting || code.length !== 6}
            type="submit"
          >
            {isSubmitting ? "Verifying…" : "Verify"}
          </button>
          <button
            className="w-full text-sm font-semibold text-[#1768ac] hover:text-[#80a900] disabled:opacity-60"
            disabled={isSubmitting}
            onClick={() => void requestCode()}
            type="button"
          >
            Resend code
          </button>
        </form>
      ) : null}

      {step === "password" ? (
        <form className="space-y-4" onSubmit={handlePasswordSubmit}>
          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="new-password"
            >
              New password
            </label>
            <input
              autoComplete="new-password"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="new-password"
              maxLength={128}
              minLength={12}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            <p className="mt-2 text-xs text-slate-500">
              Use 12–128 characters, with uppercase and lowercase letters and a number.
            </p>
          </div>
          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="confirm-password"
            >
              Confirm new password
            </label>
            <input
              autoComplete="new-password"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm outline-none transition focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="confirm-password"
              maxLength={128}
              minLength={12}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              type="password"
              value={confirmPassword}
            />
          </div>
          <button
            className="h-12 w-full rounded-lg bg-[#073b70] px-4 text-sm font-bold text-white transition hover:bg-[#0b4d8c] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Saving…" : "Reset password"}
          </button>
        </form>
      ) : null}

      {step === "complete" ? (
        <div
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-900"
          role="status"
        >
          Your password has been reset. Sign in with your new password.
        </div>
      ) : null}

      {error ? (
        <p
          aria-live="polite"
          className="mt-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
