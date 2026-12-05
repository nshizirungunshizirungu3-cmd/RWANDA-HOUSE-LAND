"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SupportContactOption } from "@/lib/support-contact-types";

const supportPrompt = "Kanda ku bufasha ushaka guhabwa. Hitamo ubwoko bw'ubufasha.";

export default function SupportWhatsAppChooser({
  contacts,
}: {
  contacts: SupportContactOption[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  function speakPrompt() {
    if (!("speechSynthesis" in window)) {
      setError("Voice guidance is not supported by this browser. Use the instructions shown above.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(supportPrompt);
    utterance.lang = "rw-RW";
    window.speechSynthesis.speak(utterance);
  }

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(supportPrompt);
    utterance.lang = "rw-RW";
    window.speechSynthesis.speak(utterance);
    return () => window.speechSynthesis.cancel();
  }, []);

  function openSupportChat(contact: SupportContactOption) {
    setSelectedId(`${contact.id}:${contact.label}`);
    setError("");
    if (!contact.helperPublicId) {
      setError("Uwo wafasha ntaraboneka. Baza Super Admin arebe ibya System Support.");
      return;
    }
    router.push(
      `/whatsapp?supportId=${encodeURIComponent(contact.id)}&supportTopic=${encodeURIComponent(contact.label)}`,
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Hitamo ubufasha ukeneye</h3>
          <p aria-live="polite" className="mt-1 text-sm text-slate-600">
            {supportPrompt}
          </p>
        </div>
        <button
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          onClick={speakPrompt}
          type="button"
        >
          Ongera wumve amabwiriza
        </button>
      </div>
      {contacts.length ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {contacts.map((contact) => (
            <button
              className={`rounded-xl border p-4 text-left transition hover:border-[#128c7e] hover:bg-emerald-50/50 disabled:cursor-not-allowed disabled:hover:border-slate-200 disabled:hover:bg-white ${
                selectedId === `${contact.id}:${contact.label}` ? "border-[#128c7e] bg-emerald-50/50" : "border-slate-200"
              }`}
              key={`${contact.id}:${contact.label}`}
              onClick={() => openSupportChat(contact)}
              type="button"
            >
              <span className="flex items-start justify-between gap-3">
                <span>
                  <span className="block text-sm font-bold text-slate-900">{contact.label}</span>
                  <span className="mt-1 block text-xs text-slate-500">Support ID · {contact.id}</span>
                  {contact.id !== "NPS0000" ? (
                    <span className="mt-1 block text-xs text-slate-500">
                      {contact.helperName} · {contact.helperRole}
                    </span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#128c7e] text-lg font-bold text-white">
                  →
                </span>
              </span>
              <span className="mt-4 block text-xs font-semibold text-[#128c7e]">
                Fungura ikiganiro muri system
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
          Nta bwoko bw&apos;ubufasha burashyirwaho kuri konti yawe.
        </p>
      )}
      {error ? (
        <p aria-live="polite" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
