"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

type ContactMethod = "email" | "phone";
type AccountType = "customer" | "seller" | "agent";
type Challenge = { id: string; prompt: string };
type AccountLocation = {
  country: string;
  province: string;
  district: string;
  sector: string;
  cell: string;
  village: string;
};

async function getHumanCheck(): Promise<Challenge> {
  const response = await fetch("/api/auth/challenge", { method: "POST" });
  const result: Partial<Challenge> & { error?: string } = await response.json();
  if (!response.ok || !result.id || !result.prompt) {
    throw new Error(result.error ?? "Unable to load verification.");
  }
  return { id: result.id, prompt: result.prompt };
}

export default function RegisterForm({
  defaultCountry,
  locationOptions,
}: {
  defaultCountry: string;
  locationOptions: Record<keyof AccountLocation, string[]>;
}) {
  const router = useRouter();
  const [method, setMethod] = useState<ContactMethod>("email");
  const [accountType, setAccountType] = useState<AccountType>("customer");
  const [name, setName] = useState("");
  const [accountLocation, setAccountLocation] = useState<AccountLocation>({
    country: defaultCountry,
    province: "",
    district: "",
    sector: "",
    cell: "",
    village: "",
  });
  const [referralSource, setReferralSource] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [agentEmail, setAgentEmail] = useState("");
  const [agentPhone, setAgentPhone] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    getHumanCheck()
      .then(setChallenge)
      .catch(() => setError("Unable to load verification. Try again."));
  }, []);

  async function refreshChallenge() {
    setError("");
    setAnswer("");
    try {
      setChallenge(await getHumanCheck());
    } catch {
      setError("Unable to load verification. Try again.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!challenge) {
      setError("Load a verification question first.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          method: accountType === "agent" ? "email" : method,
          identifier: accountType === "agent" ? agentEmail : identifier,
          password,
          accountType,
          ...(accountType === "agent" || accountType === "customer"
            ? {
                ...accountLocation,
                ...(accountType === "agent" ? { referralSource } : {}),
              }
            : {}),
          ...(accountType === "agent"
            ? {
                agentEmail,
                agentPhone,
              }
            : {}),
          challengeId: challenge.id,
          answer,
        }),
      });
      const result: {
        error?: string;
        code?: string;
        redirectTo?: string;
      } = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Unable to create your account.");
        if (result.code === "HUMAN_CHECK_FAILED") {
          setChallenge(await getHumanCheck());
          setAnswer("");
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

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div>
        <label
          className="mb-1.5 block text-sm font-bold text-slate-800"
          htmlFor="account-name"
        >
          Full name
        </label>
        <input
          autoComplete="name"
          className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
          id="account-name"
          maxLength={80}
          minLength={2}
          onChange={(event) => setName(event.target.value)}
          required
          value={name}
        />
      </div>

      <div>
        <span className="mb-1.5 block text-sm font-bold text-slate-800">
          Account type
        </span>
        <div className="grid grid-cols-3 gap-2">
          {(["customer", "seller", "agent"] as const).map((type) => (
            <button
              aria-pressed={accountType === type}
              className={`h-11 rounded-lg border text-sm font-semibold transition ${
                accountType === type
                  ? "border-[#1768ac] bg-blue-50 text-[#073b70]"
                  : "border-slate-300 text-slate-600 hover:bg-slate-50"
              }`}
              key={type}
              onClick={() => setAccountType(type)}
              type="button"
            >
              {type === "customer"
                ? "Customer"
                : type === "seller"
                  ? "Seller"
                  : "Agent"}
            </button>
          ))}
        </div>
      </div>

      {accountType === "agent" || accountType === "customer" ? (
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-bold text-slate-800">
            {accountType === "agent" ? "Agent work location" : "Your location (optional)"}
          </legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {(
              [
                ["country", "Country"],
                ["province", "Province"],
                ["district", "District"],
                ["sector", "Sector"],
                ["cell", "Cell"],
                ["village", "Village"],
              ] as const
            ).map(([key, label]) => (
              <label className="text-xs font-semibold text-slate-600" key={key}>
                {label}
                <datalist id={`register-${key}-options`}>
                  {locationOptions[key].map((option) => (
                    <option key={option} value={option} />
                  ))}
                </datalist>
                <input
                  autoComplete="address-level1"
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
                  list={`register-${key}-options`}
                  maxLength={100}
                  onChange={(event) =>
                    setAccountLocation((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                  required={accountType === "agent"}
                  value={accountLocation[key]}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {accountType === "agent" ? (
        <div>
          <label
            className="mb-1.5 block text-sm font-bold text-slate-800"
            htmlFor="agent-referral-source"
          >
            Where did you hear about ILS?
          </label>
          <input
            autoComplete="off"
            className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            id="agent-referral-source"
            maxLength={200}
            onChange={(event) => setReferralSource(event.target.value)}
            required
            value={referralSource}
          />
        </div>
      ) : null}

      {accountType === "agent" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label
            className="block text-sm font-bold text-slate-800"
            htmlFor="agent-email"
          >
            Email address
            <input
              autoComplete="email"
              className="mt-1.5 h-12 w-full rounded-lg border border-slate-300 px-4 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="agent-email"
              maxLength={254}
              onChange={(event) => setAgentEmail(event.target.value)}
              placeholder="email@example.com"
              required
              type="email"
              value={agentEmail}
            />
          </label>
          <label
            className="block text-sm font-bold text-slate-800"
            htmlFor="agent-phone"
          >
            Phone number
            <input
              autoComplete="tel"
              className="mt-1.5 h-12 w-full rounded-lg border border-slate-300 px-4 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              id="agent-phone"
              inputMode="tel"
              maxLength={30}
              onChange={(event) => setAgentPhone(event.target.value)}
              placeholder="079..."
              required
              type="tel"
              value={agentPhone}
            />
          </label>
        </div>
      ) : (
      <div>
        <div
          aria-label="Contact method"
          className="mb-2 grid grid-cols-2 rounded-lg bg-slate-100 p-1"
          role="tablist"
        >
          <button
            aria-selected={method === "phone"}
            className={`rounded-md px-3 py-2 text-sm font-semibold transition ${
              method === "phone"
                ? "bg-white text-[#073b70] shadow-sm"
                : "text-slate-500 hover:text-[#073b70]"
            }`}
            onClick={() => {
              setMethod("phone");
              setIdentifier("");
            }}
            role="tab"
            type="button"
          >
            Phone Number
          </button>
          <button
            aria-selected={method === "email"}
            className={`rounded-md px-3 py-2 text-sm font-semibold transition ${
              method === "email"
                ? "bg-white text-[#073b70] shadow-sm"
                : "text-slate-500 hover:text-[#073b70]"
            }`}
            onClick={() => {
              setMethod("email");
              setIdentifier("");
            }}
            role="tab"
            type="button"
          >
            Email Address
          </button>
        </div>
        <label
          className="mb-1.5 block text-sm font-bold text-slate-800"
          htmlFor="register-identifier"
        >
          {method === "email" ? "Email Address" : "Phone Number"}
        </label>
        <input
          autoComplete={method === "email" ? "email" : "tel"}
          className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
          id="register-identifier"
          inputMode={method === "phone" ? "tel" : "email"}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder={method === "email" ? "email@example.com" : "079..."}
          required
          type={method === "email" ? "email" : "tel"}
          value={identifier}
        />
      </div>
      )}

      <div>
        <label
          className="mb-1.5 block text-sm font-bold text-slate-800"
          htmlFor="register-password"
        >
          Password
        </label>
        <div className="relative">
          <input
            autoComplete="new-password"
            className="h-12 w-full rounded-lg border border-slate-300 bg-slate-50 px-4 pr-12 text-sm outline-none transition placeholder:text-slate-400 focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            id="register-password"
            minLength={8}
            onChange={(event) => setPassword(event.target.value)}
            required
            type={showPassword ? "text" : "password"}
            value={password}
          />
          <button
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1768ac]"
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
        <label
          className="block text-sm font-bold text-[#073b70]"
          htmlFor="register-human-answer"
        >
          Verify: {challenge?.prompt ?? "Loading…"}
        </label>
        <div className="mt-2 flex gap-2">
          <input
            autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
            id="register-human-answer"
            inputMode="numeric"
            onChange={(event) => setAnswer(event.target.value)}
            required
            value={answer}
          />
          <button
            className="rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-600 hover:bg-white"
            onClick={() => void refreshChallenge()}
            type="button"
          >
            New
          </button>
        </div>
      </div>

      {error ? (
        <p
          aria-live="polite"
          className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      <button
        className="h-12 w-full rounded-lg bg-[#073b70] px-4 text-sm font-bold text-white transition hover:bg-[#0b4d8c] focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting || !challenge}
        type="submit"
      >
        {isSubmitting ? "Creating…" : "Create Account"}
      </button>

      <p className="text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link
          className="font-semibold text-[#1768ac] hover:text-[#80a900]"
          href="/admin/login"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
