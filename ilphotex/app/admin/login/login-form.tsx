"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";

type LoginMethod = "email" | "phone";
type Challenge = { id: string; prompt: string };
type MfaSetup = {
  mode: "enroll" | "verify";
  secret?: string;
  otpauthUrl?: string;
};

export default function LoginForm() {
  const router = useRouter();
  const [method, setMethod] = useState<LoginMethod>("phone");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [answer, setAnswer] = useState("");
  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaEndpoint, setMfaEndpoint] = useState("/api/auth/admin-mfa");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function loadChallenge() {
    const response = await fetch("/api/auth/challenge", { method: "POST" });
    const result: Partial<Challenge> & { error?: string } = await response.json();

    if (!response.ok || !result.id || !result.prompt) {
      throw new Error(result.error ?? "Unable to load verification.");
    }

    setChallenge({ id: result.id, prompt: result.prompt });
    setAnswer("");
  }

  async function loadMfaSetup(endpoint: string) {
    const response = await fetch(endpoint, { cache: "no-store" });
    const result: MfaSetup & { error?: string } = await response.json();
    if (!response.ok || (result.mode !== "enroll" && result.mode !== "verify")) {
      throw new Error(result.error ?? "Unable to load authenticator setup.");
    }
    setMfaSetup(result);
    setMfaCode("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (step === 3) {
      setIsSubmitting(true);
      try {
        const response = await fetch(mfaEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: mfaCode }),
        });
        const result: { error?: string; redirectTo?: string } =
          await response.json();
        if (!response.ok) {
          setError(result.error ?? "Authenticator verification failed.");
          setMfaCode("");
          return;
        }
        router.replace(result.redirectTo ?? "/admin");
        router.refresh();
      } catch {
        setError("A connection error occurred. Try again.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (step === 1) {
      setIsSubmitting(true);
      try {
        await loadChallenge();
        setStep(2);
      } catch {
        setError("Unable to load verification. Try again.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!challenge) {
      setError("Load a new verification question.");
      setStep(1);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          identifier,
          password,
          challengeId: challenge.id,
          answer,
        }),
      });
      const result: {
        error?: string;
        code?: string;
        redirectTo?: string;
        requiresMfa?: boolean;
        mfaMode?: "enroll" | "verify";
        mfaType?: "admin" | "agent";
      } = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Unable to sign in. Try again.");
        if (result.code === "HUMAN_CHECK_FAILED") {
          await loadChallenge();
        } else {
          setStep(1);
          setChallenge(null);
        }
        return;
      }

      if (result.requiresMfa) {
        const endpoint =
          result.mfaType === "agent"
            ? "/api/auth/agent-mfa"
            : "/api/auth/admin-mfa";
        setMfaEndpoint(endpoint);
        setStep(3);
        try {
          await loadMfaSetup(endpoint);
        } catch (setupError) {
          setError(
            setupError instanceof Error
              ? setupError.message
              : "Unable to load authenticator setup. Try again.",
          );
        }
        return;
      }

      router.replace(result.redirectTo ?? "/account");
      router.refresh();
    } catch {
      setError("A connection error occurred. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function chooseMethod(nextMethod: LoginMethod) {
    setMethod(nextMethod);
    setIdentifier("");
    setError("");
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <ol
        aria-label="Sign-in progress"
        className="relative mx-auto mb-2 flex max-w-[310px] items-start justify-between"
      >
        <span
          aria-hidden="true"
          className="absolute left-10 right-10 top-5 h-0.5 bg-slate-200"
        />
        <li
          aria-current={step === 1 ? "step" : undefined}
          className="z-10 flex w-20 flex-col items-center gap-1.5"
        >
          <span
            className={`flex size-10 items-center justify-center rounded-full text-sm font-bold ${
              step === 1
                ? "bg-[#073b70] text-white shadow-lg shadow-blue-900/20"
                : "border-2 border-slate-200 bg-slate-50 text-slate-500"
            }`}
          >
            1
          </span>
          <span
            className={`text-xs font-semibold ${
              step === 1 ? "text-[#073b70]" : "text-slate-500"
            }`}
          >
            Sign In
          </span>
        </li>
        <li
          aria-current={step === 2 ? "step" : undefined}
          className="z-10 flex w-20 flex-col items-center gap-1.5"
        >
          <span
            className={`flex size-10 items-center justify-center rounded-full text-sm font-bold ${
              step === 2
                ? "bg-[#073b70] text-white shadow-lg shadow-blue-900/20"
                : "border-2 border-slate-200 bg-slate-50 text-slate-500"
            }`}
          >
            2
          </span>
          <span
            className={`text-xs font-semibold ${
              step === 2 ? "text-[#073b70]" : "text-slate-500"
            }`}
          >
            Human Check
          </span>
        </li>
        <li
          aria-current={step === 3 ? "step" : undefined}
          className="z-10 flex w-20 flex-col items-center gap-1.5"
        >
          <span
            className={`flex size-10 items-center justify-center rounded-full text-sm font-bold ${
              step === 3
                ? "bg-[#073b70] text-white shadow-lg shadow-blue-900/20"
                : "border-2 border-slate-200 bg-slate-50 text-slate-500"
            }`}
          >
            3
          </span>
          <span
            className={`text-center text-xs font-semibold ${
              step === 3 ? "text-[#073b70]" : "text-slate-500"
            }`}
          >
            Authenticator
          </span>
        </li>
      </ol>

      {step === 1 ? (
        <>
          <div
            aria-label="Choose sign-in method"
            className="grid grid-cols-2 rounded-lg bg-slate-100 p-1"
          >
            <button
              aria-pressed={method === "phone"}
              className={`rounded-md px-3 py-2.5 text-sm font-semibold transition ${
                method === "phone"
                  ? "bg-white text-[#073b70] shadow-sm"
                  : "text-slate-500 hover:text-[#073b70]"
              }`}
              onClick={() => chooseMethod("phone")}
              type="button"
            >
              <span className="flex items-center justify-center gap-1.5">
                <svg
                  aria-hidden="true"
                  className="size-4"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M6.6 2.8h3.1c.5 0 .9.3 1 .8l.9 4a1 1 0 0 1-.3 1l-1.9 1.6a15.4 15.4 0 0 0 5.4 5.4l1.6-1.9a1 1 0 0 1 1-.3l4 .9c.5.1.8.5.8 1v3.1c0 .6-.4 1-1 1C10.7 19.4 4.6 13.3 4.6 5.8c0-.6.4-1 1-1Z" />
                </svg>
                Phone Number
              </span>
            </button>
            <button
              aria-pressed={method === "email"}
              className={`rounded-md px-3 py-2.5 text-sm font-semibold transition ${
                method === "email"
                  ? "bg-white text-[#073b70] shadow-sm"
                  : "text-slate-500 hover:text-[#073b70]"
              }`}
              onClick={() => chooseMethod("email")}
              type="button"
            >
              <span className="flex items-center justify-center gap-1.5">
                <svg
                  aria-hidden="true"
                  className="size-4"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h13A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-13Zm2.2-.3 6.8 5.1 6.8-5.1H5.2Zm13.8 2.4-6.4 4.8a1 1 0 0 1-1.2 0L5 7.6v10.9c0 .3.2.5.5.5h13c.3 0 .5-.2.5-.5V7.6Z" />
                </svg>
                Email Address
              </span>
            </button>
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="login-identifier"
            >
              {method === "email" ? "Email Address" : "Phone Number"}
            </label>
            <div className="relative">
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                {method === "email" ? (
                  <>
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m4 7 8 6 8-6" />
                  </>
                ) : (
                  <path d="M6.6 2.8h3.1c.5 0 .9.3 1 .8l.9 4a1 1 0 0 1-.3 1l-1.9 1.6a15.4 15.4 0 0 0 5.4 5.4l1.6-1.9a1 1 0 0 1 1-.3l4 .9c.5.1.8.5.8 1v3.1c0 .6-.4 1-1 1C10.7 19.4 4.6 13.3 4.6 5.8c0-.6.4-1 1-1Z" />
                )}
              </svg>
              <input
                autoComplete={method === "email" ? "username" : "tel"}
                className="h-12 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
                id="login-identifier"
                inputMode={method === "phone" ? "tel" : "email"}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder={
                  method === "email" ? "email@example.com" : "079..."
                }
                required
                type={method === "email" ? "email" : "tel"}
                value={identifier}
              />
            </div>
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="admin-password"
            >
              Password
            </label>
            <div className="relative">
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
              </svg>
              <input
                autoComplete="current-password"
                className="h-12 w-full rounded-lg border border-slate-300 bg-slate-50 pl-10 pr-12 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
                id="admin-password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200 hover:text-[#073b70] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1768ac]"
                onClick={() => setShowPassword((visible) => !visible)}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  className="size-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  {showPassword ? (
                    <>
                      <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                      <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c5.2 0 8.8 4.7 9.5 6-.3.6-1.3 2-2.8 3.5M6.2 6.2C4.1 7.5 2.8 9.4 2.5 11c.7 1.3 4.3 6 9.5 6 1.1 0 2.1-.2 3-.6" />
                    </>
                  ) : (
                    <>
                      <path d="M2.5 12s3.2-6 9.5-6 9.5 6 9.5 6-3.2 6-9.5 6-9.5-6-9.5-6Z" />
                      <circle cx="12" cy="12" r="2.5" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </div>
        </>
      ) : step === 2 ? (
        <>
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-center">
            <p className="text-sm font-bold text-[#073b70]">Verify</p>
            <p className="mt-2 text-2xl font-extrabold tracking-wider text-[#073b70]">
              {challenge?.prompt ?? "…"}
            </p>
          </div>
          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="human-answer"
            >
              Answer
            </label>
            <input
              autoComplete="off"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="human-answer"
              inputMode="numeric"
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="?"
              required
              value={answer}
            />
          </div>
          <button
            className="text-sm font-semibold text-[#1768ac] hover:text-[#80a900] disabled:opacity-60"
            disabled={isSubmitting}
            onClick={() => {
              setIsSubmitting(true);
              setError("");
              loadChallenge()
                .catch(() => setError("Unable to load verification. Try again."))
                .finally(() => setIsSubmitting(false));
            }}
            type="button"
          >
            New question
          </button>
        </>
      ) : (
        <>
          <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
            <p className="text-sm font-bold text-[#073b70]">
              {mfaSetup?.mode === "enroll"
                ? "Set up your authenticator app"
                : "Verify your authenticator"}
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {mfaSetup?.mode === "enroll"
                ? "Scan the QR code with an authenticator app, then enter its current six-digit code to finish enrollment."
                : "Enter the current six-digit code from your authenticator app."}
            </p>
          </div>
          {mfaSetup?.mode === "enroll" && mfaSetup.otpauthUrl && mfaSetup.secret ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 p-4">
              <QRCodeSVG value={mfaSetup.otpauthUrl} size={180} level="M" />
              <p className="text-xs font-semibold text-slate-500">
                Manual setup key
              </p>
              <code className="select-all rounded bg-slate-100 px-3 py-2 text-sm font-bold tracking-widest text-slate-800">
                {mfaSetup.secret}
              </code>
            </div>
          ) : null}
          <div>
            <label
              className="mb-1.5 block text-sm font-bold text-slate-800"
              htmlFor="admin-mfa-code"
            >
              Authenticator code
            </label>
            <input
              autoComplete="one-time-code"
              className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-center font-mono text-lg tracking-[0.3em] outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="admin-mfa-code"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) =>
                setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              pattern="\d{6}"
              placeholder="000000"
              required
              value={mfaCode}
            />
          </div>
        </>
      )}

      {error ? (
        <p
          aria-live="polite"
          className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        {step > 1 ? (
          <button
            className="h-12 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            disabled={isSubmitting}
            onClick={() => {
              setStep(1);
              setChallenge(null);
              setAnswer("");
              setMfaSetup(null);
              setMfaCode("");
              setError("");
            }}
            type="button"
          >
            Back
          </button>
        ) : null}
        <button
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-[#073b70] px-4 text-sm font-bold text-white transition hover:bg-[#0b4d8c] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={
            isSubmitting ||
            (step === 2 && !challenge) ||
            (step === 3 && (!mfaSetup || mfaCode.length !== 6))
          }
          type="submit"
        >
          {isSubmitting
            ? step === 1
              ? "Loading…"
              : "Verifying…"
            : step === 1
              ? "Sign In"
              : step === 2
                ? "Verify & Continue"
                : mfaSetup?.mode === "enroll"
                  ? "Enable MFA & Sign In"
                  : "Verify & Sign In"}
        </button>
      </div>
    </form>
  );
}
