"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import SellerAgentChat from "@/app/seller/support-chat";

export default function GuestListingChat({
  listingId,
  listingTitle,
  agentName,
  initialThreadId,
}: {
  listingId: string;
  listingTitle: string;
  agentName: string;
  initialThreadId: string;
}) {
  const router = useRouter();
  const [threadId, setThreadId] = useState(initialThreadId);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleAccessLost = useCallback(() => {
    setThreadId("");
    setError("Enter your phone number to continue this chat.");
    router.replace(`/whatsapp/guest?listingId=${encodeURIComponent(listingId)}`);
  }, [listingId, router]);

  async function startChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/listing-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, phone }),
      });
      const result: { error?: string; threadId?: string } = await response.json();
      if (!response.ok || !result.threadId) {
        throw new Error(result.error ?? "Unable to start this chat.");
      }
      setThreadId(result.threadId);
      setPhone("");
      router.replace(
        `/whatsapp/guest?listingId=${encodeURIComponent(listingId)}&threadId=${encodeURIComponent(result.threadId)}`,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to start this chat.");
    } finally {
      setBusy(false);
    }
  }

  if (threadId) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-[1100px] flex-col px-3 py-4 sm:px-6">
        <SellerAgentChat
          conversationContext={`About: ${listingTitle}`}
          introMessage="Mbere yo kugira icyo uganiriza agent, banza wandike nimero yawe ya telefone kugira ngo agufashe."
          participant="customer"
          participantId={threadId}
          peerName={agentName}
          threadId={threadId}
          transport="guest"
          onGuestAccessLost={handleAccessLost}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-[1100px] flex-col gap-4 px-3 py-4 sm:px-6">
      <header className="flex items-center justify-between gap-3 rounded-2xl border border-sky-300 bg-gradient-to-r from-sky-700 via-sky-600 to-blue-600 px-4 py-4 text-white shadow-lg shadow-sky-200/70 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/15 text-xl font-bold">W</span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold sm:text-lg">{agentName}</h1>
            <p className="truncate text-xs text-sky-100">About: {listingTitle}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold">
          WhatsApp chat
        </span>
      </header>

      <section className="flex min-h-[65vh] flex-1 flex-col overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-xl shadow-sky-200/50">
        <div className="border-b border-sky-100 bg-sky-50 px-4 py-3">
          <p className="truncate text-sm font-bold text-slate-800">{listingTitle}</p>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto bg-[#f7fafc] p-4 sm:p-6">
          <div className="flex justify-start">
            <article className="max-w-[90%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 text-slate-800 shadow-sm sm:max-w-[75%]">
              <p className="text-xs font-bold text-sky-700">ILS Support</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                Mbere yo kugira icyo uganiriza agent, banza wandike nimero yawe ya telefone kugira ngo agufashe.
              </p>
            </article>
          </div>
        </div>
        {error ? <p aria-live="polite" className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
        <form className="border-t border-sky-100 bg-sky-50 p-4 sm:p-5" onSubmit={(event) => void startChat(event)}>
          <label className="block text-sm font-semibold text-slate-700" htmlFor="guest-chat-phone">
            Nimero ya telefone yawe
            <input
              autoComplete="tel"
              className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
              id="guest-chat-phone"
              maxLength={32}
              onChange={(event) => setPhone(event.currentTarget.value)}
              placeholder="+250 7xx xxx xxx"
              required
              type="tel"
              value={phone}
            />
          </label>
          <button
            className="mt-3 min-h-11 w-full rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60"
            disabled={busy || !phone.trim()}
            type="submit"
          >
            {busy ? "Starting chat…" : "Komeza kuganira"}
          </button>
        </form>
      </section>
    </main>
  );
}
