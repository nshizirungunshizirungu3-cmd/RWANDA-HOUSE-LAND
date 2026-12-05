"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type Challenge = { id: string; prompt: string };

async function loadChallenge(): Promise<Challenge> {
  const response = await fetch("/api/auth/challenge", { method: "POST" });
  const result: Partial<Challenge> & { error?: string } = await response.json();
  if (!response.ok || !result.id || !result.prompt) {
    throw new Error(result.error ?? "Unable to load verification.");
  }
  return { id: result.id, prompt: result.prompt };
}

export default function ContactForm({
  listingId,
  listingTitle,
  siteName,
}: {
  listingId: string;
  listingTitle: string;
  siteName: string;
}) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadChallenge()
      .then(setChallenge)
      .catch(() => setError("Unable to load verification. Refresh the page."));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setReference("");
    if (!challenge) {
      setError("Load a verification question first.");
      return;
    }

    setIsSubmitting(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const value = (name: string) => formData.get(name)?.toString() ?? "";
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: value("name"),
          email: value("email"),
          phone: value("phone"),
          subject: value("subject"),
          message: value("message"),
          listingId,
          challengeId: challenge.id,
          answer,
        }),
      });
      const result: { error?: string; reference?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to send your message.");
        if (response.status === 400) {
          setChallenge(await loadChallenge());
          setAnswer("");
        }
        return;
      }
      setReference(result.reference ?? "");
      setAnswer("");
      setChallenge(await loadChallenge());
      form.reset();
    } catch {
      setError("Connection error. Your message was not sent.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100";

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        className="text-sm font-semibold text-[#1768ac] hover:underline"
        href={listingId ? `/property/${encodeURIComponent(listingId)}` : "/"}
      >
        Back to {listingTitle ? "listing" : "home"}
      </Link>
      <form
        className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        onSubmit={submit}
      >
        <h1 className="text-2xl font-bold text-[#092f57]">
          Contact {siteName}
        </h1>
        {listingTitle ? (
          <p className="mt-2 text-sm text-slate-600">
            About: <span className="font-semibold">{listingTitle}</span>
          </p>
        ) : null}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            Your name
            <input className={inputClass} maxLength={100} name="name" required />
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Email
            <input
              className={inputClass}
              maxLength={254}
              name="email"
              required
              type="email"
            />
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Phone (optional)
            <input
              className={inputClass}
              maxLength={32}
              name="phone"
              type="tel"
            />
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Subject
            <input
              className={inputClass}
              defaultValue={listingTitle ? `Question about ${listingTitle}` : ""}
              maxLength={160}
              minLength={3}
              name="subject"
              required
            />
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            Message
            <textarea
              className="mt-1.5 min-h-32 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100"
              maxLength={5000}
              minLength={10}
              name="message"
              required
            />
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
            {challenge?.prompt ?? "Loading verification…"}
            <input
              className={inputClass}
              inputMode="numeric"
              onChange={(event) => setAnswer(event.target.value)}
              required
              value={answer}
            />
          </label>
        </div>
        {error ? (
          <p aria-live="polite" className="mt-4 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {reference ? (
          <p aria-live="polite" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
            Message received. Reference: {reference}
          </p>
        ) : null}
        <button
          className="mt-5 w-full rounded-lg bg-[#073b70] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={isSubmitting || !challenge}
          type="submit"
        >
          {isSubmitting ? "Sending…" : "Send message"}
        </button>
      </form>
    </div>
  );
}
