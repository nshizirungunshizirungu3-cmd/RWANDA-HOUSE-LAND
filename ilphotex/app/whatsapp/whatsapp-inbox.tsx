"use client";

import { useEffect, useMemo, useState } from "react";
import SellerAgentChat from "@/app/seller/support-chat";
import type {
  WhatsAppContact,
  WhatsAppConversation,
  WhatsAppIdentity,
} from "@/lib/whatsapp-types";

const participantByRole = {
  ADMIN: "admin",
  AGENT: "agent",
  SELLER: "seller",
  CUSTOMER: "customer",
} as const;

const roleLabels = {
  ADMIN: "Super Admin",
  AGENT: "Agent",
  SELLER: "Seller",
  CUSTOMER: "Customer",
} as const;

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function displayTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

function formatError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function WhatsAppInbox({
  identity,
  initialConversations,
  supportSelection,
}: {
  identity: WhatsAppIdentity;
  initialConversations: WhatsAppConversation[];
  supportSelection: { id: string; topic: string } | null;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [selectedId, setSelectedId] = useState(initialConversations[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<WhatsAppContact[]>([]);
  const [contactsHasMore, setContactsHasMore] = useState(false);
  const [contactPage, setContactPage] = useState(1);
  const [searchLoading, setSearchLoading] = useState(false);
  const [addingContactId, setAddingContactId] = useState("");
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const selectedConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === selectedId) ?? null,
    [conversations, selectedId],
  );
  const existingPeerKeys = useMemo(
    () =>
      new Set(
        conversations.map(
          (conversation) => `${conversation.peerRole}:${conversation.peerPublicId}`,
        ),
      ),
    [conversations],
  );

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      const search = query.trim();
      if (!search && !identity.canViewAllContacts) {
        setContacts([]);
        setContactsHasMore(false);
        setSearchError("");
        setSearchLoading(false);
        return;
      }
      setSearchLoading(true);
      setSearchError("");
      try {
        const response = await fetch(
          `/api/whatsapp/contacts?q=${encodeURIComponent(search)}&page=${contactPage}`,
          { cache: "no-store" },
        );
        const result: {
          error?: string;
          contacts?: WhatsAppContact[];
          hasMore?: boolean;
        } = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not search contacts.");
        if (active) {
          const nextContacts = result.contacts ?? [];
          setContacts((current) =>
            contactPage === 1
              ? nextContacts
              : [
                  ...current,
                  ...nextContacts.filter(
                    (contact) =>
                      !current.some(
                        (item) =>
                          item.publicId === contact.publicId &&
                          item.role === contact.role,
                      ),
                  ),
                ],
          );
          setContactsHasMore(Boolean(result.hasMore));
        }
      } catch (reason) {
        if (active) setSearchError(formatError(reason, "Could not search contacts."));
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [contactPage, identity.canViewAllContacts, identity.role, query]);

  useEffect(() => {
    const supportId = supportSelection?.id;
    const supportTopic = supportSelection?.topic;
    if (!supportId || !supportTopic) return;
    let active = true;
    async function openConfiguredSupportChat() {
      setError("");
      try {
        const response = await fetch("/api/whatsapp/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            supportOptionId: supportId,
            supportTopic,
          }),
        });
        const result: {
          error?: string;
          conversation?: WhatsAppConversation;
        } = await response.json();
        if (!response.ok || !result.conversation) {
          throw new Error(result.error ?? "Could not open the Support conversation.");
        }
        if (!active) return;
        const conversation = result.conversation;
        setConversations((current) => [
          conversation,
          ...current.filter((item) => item.id !== conversation.id),
        ]);
        setSelectedId(conversation.id);
      } catch (reason) {
        if (active) {
          setError(formatError(reason, "Could not open the Support conversation."));
        }
      }
    }
    void openConfiguredSupportChat();
    return () => {
      active = false;
    };
  }, [supportSelection?.id, supportSelection?.topic]);

  useEffect(() => {
    let active = true;
    let refreshing = false;
    async function refreshConversations() {
      if (refreshing || document.visibilityState !== "visible") return;
      refreshing = true;
      try {
        const response = await fetch("/api/whatsapp/conversations", { cache: "no-store" });
        const result: { conversations?: WhatsAppConversation[] } = await response.json();
        if (!response.ok) return;
        if (!active) return;
        setConversations(result.conversations ?? []);
        setSelectedId((current) => {
          if (!current) return "";
          return result.conversations?.some((item) => item.id === current)
            ? current
            : result.conversations?.[0]?.id ?? "";
        });
      } catch {
        if (active) setError("Could not refresh the conversation list.");
      } finally {
        refreshing = false;
      }
    }
    const timer = window.setInterval(() => void refreshConversations(), 15000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshConversations();
      }
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  async function openContact(contact: WhatsAppContact) {
    const contactKey = `${contact.role}:${contact.publicId}`;
    setAddingContactId(contactKey);
    setError("");
    try {
      const response = await fetch("/api/whatsapp/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          peerRole: contact.role,
          peerPublicId: contact.publicId,
        }),
      });
      const result: { error?: string; conversation?: WhatsAppConversation } = await response.json();
      const conversation = result.conversation;
      if (!response.ok || !conversation) {
        throw new Error(result.error ?? "Could not open this conversation.");
      }
      setConversations((current) => [
        conversation,
        ...current.filter((item) => item.id !== conversation.id),
      ]);
      setSelectedId(conversation.id);
      setQuery("");
      setContactPage(1);
      setContacts([]);
      setContactsHasMore(false);
    } catch (reason) {
      setError(formatError(reason, "Could not open this conversation."));
    } finally {
      setAddingContactId("");
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-[1500px] flex-col gap-4 px-3 py-4 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-300 bg-gradient-to-r from-sky-700 via-sky-600 to-blue-600 px-4 py-4 text-white shadow-lg shadow-sky-200/70 sm:px-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full border border-white/30 bg-white/15 text-xl font-bold text-white shadow-inner">W</span>
          <div>
            <h1 className="text-lg font-bold text-white">WhatsApp Messages</h1>
            <p className="text-xs text-sky-100">{identity.name} · {roleLabels[identity.role]}</p>
          </div>
        </div>
        <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
          {conversations.length} conversation{conversations.length === 1 ? "" : "s"}
        </span>
      </header>

      {error ? (
        <p aria-live="polite" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>
      ) : null}

      <section className="grid h-[calc(100vh-13rem)] min-h-[65vh] flex-1 overflow-hidden rounded-2xl border border-sky-200 bg-white/95 shadow-xl shadow-sky-200/50 backdrop-blur-sm lg:grid-cols-[350px_minmax(0,1fr)]">
        <aside className={`flex min-h-0 flex-col border-b border-sky-100 lg:border-b-0 lg:border-r ${selectedConversation ? "hidden lg:flex" : "flex"}`}>
          <div className="shrink-0 border-b border-sky-100 bg-sky-50/70 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-800">People</h2>
                <p className="mt-0.5 text-xs text-slate-500">Find someone to message</p>
              </div>
              {identity.canViewAllContacts ? (
                <span className="rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-sky-800">
                  Directory
                </span>
              ) : null}
            </div>
            <label className="sr-only" htmlFor="whatsapp-contact-search">Find a contact by name or public ID</label>
            <div className="relative">
              <svg aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-sky-600" fill="none" viewBox="0 0 24 24">
                <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
                <path d="m16 16 4.2 4.2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
              </svg>
              <input
                autoComplete="off"
                className="w-full rounded-xl border border-sky-200 bg-white py-3 pl-10 pr-10 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-sky-300 focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                id="whatsapp-contact-search"
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                  setContactPage(1);
                  setContacts([]);
                  setContactsHasMore(false);
                }}
                placeholder="Search name or public ID"
                value={query}
              />
              {query ? (
                <button
                  aria-label="Clear contact search"
                  className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-sky-50 hover:text-sky-800"
                  onClick={() => {
                    setQuery("");
                    setContactPage(1);
                    setContacts([]);
                    setContactsHasMore(false);
                  }}
                  type="button"
                >
                  <span aria-hidden="true" className="text-lg leading-none">×</span>
                </button>
              ) : null}
            </div>
            {query || identity.canViewAllContacts ? (
              <div aria-live="polite" className="mt-3 overflow-hidden rounded-xl border border-sky-100 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-white px-3 py-2">
                  <p className="text-xs font-semibold text-slate-600">
                    {identity.canViewAllContacts && !query ? "System user directory" : "Search results"}
                  </p>
                  <span className="text-[10px] font-medium text-slate-400">
                    {searchLoading ? "Searching…" : `${contacts.length} found`}
                  </span>
                </div>
                <div className="max-h-[40vh] divide-y divide-sky-50 overflow-y-auto overscroll-contain sm:max-h-[45vh] lg:max-h-[35vh]">
                  {searchError ? <p className="px-3 py-2 text-xs text-red-700">{searchError}</p> : null}
                  {contacts.map((contact) => {
                    const key = `${contact.role}:${contact.publicId}`;
                    const existing = existingPeerKeys.has(key);
                    return (
                      <div className="flex items-center gap-3 px-3 py-3 transition hover:bg-sky-50/80" key={key}>
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-100 to-blue-100 text-xs font-bold text-sky-800 ring-1 ring-sky-200/70">{initials(contact.name)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-800">{contact.name}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                            {roleLabels[contact.role]} · ID {contact.publicId}
                          </span>
                        </span>
                        <button
                          className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
                          disabled={addingContactId === key}
                          onClick={() => void openContact(contact)}
                          type="button"
                        >
                          {addingContactId === key ? "Opening…" : existing ? "Open" : "Add"}
                        </button>
                      </div>
                    );
                  })}
                  {!searchLoading && !searchError && contacts.length === 0 ? (
                    <p className="px-3 py-5 text-center text-xs text-slate-500">
                      {identity.canViewAllContacts && !query
                        ? "No other accounts are available."
                        : "No matching contacts."}
                    </p>
                  ) : null}
                </div>
                {contactsHasMore ? (
                  <div className="border-t border-sky-100 bg-sky-50/60 p-2">
                    <button
                      className="w-full rounded-lg border border-sky-200 bg-white py-2 text-xs font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-50 disabled:cursor-wait disabled:opacity-60"
                      disabled={searchLoading}
                      onClick={() => setContactPage((current) => current + 1)}
                      type="button"
                    >
                      {searchLoading ? "Loading…" : "Load more people"}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <nav aria-label="Conversations" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {conversations.length ? conversations.map((conversation) => (
              <button
                aria-current={selectedId === conversation.id ? "true" : undefined}
                className={`flex w-full items-center gap-3 border-b border-sky-100 px-4 py-3 text-left transition hover:bg-sky-50 ${
                  selectedId === conversation.id ? "bg-sky-100/70" : ""
                }`}
                key={conversation.id}
                onClick={() => setSelectedId(conversation.id)}
                type="button"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-800">{initials(conversation.peerName)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{conversation.peerName}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{displayTime(conversation.updatedAt)}</span>
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs text-slate-500">
                      {conversation.preview || conversation.subject}
                      {conversation.peerPublicId ? ` · ${conversation.peerPublicId}` : ""}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {conversation.channel === "GUEST" ? "Website guest" : roleLabels[conversation.peerRole]}
                    </span>
                  </span>
                </span>
              </button>
            )) : (
              <p className="px-5 py-10 text-center text-sm text-slate-500">Search for a contact to start a conversation.</p>
            )}
          </nav>
        </aside>

        <div className={`min-h-0 min-w-0 ${selectedConversation ? "block" : "hidden lg:block"}`}>
          {selectedConversation ? (
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex items-center gap-3 border-b border-sky-100 bg-sky-50/70 px-4 py-3 sm:px-5">
                <button
                  aria-label="Back to conversations"
                  className="rounded-lg px-2 py-1 text-lg text-sky-800 hover:bg-sky-100 lg:hidden"
                  onClick={() => setSelectedId("")}
                  type="button"
                >
                  ←
                </button>
                <span className="flex size-10 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-800">{initials(selectedConversation.peerName)}</span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900">{selectedConversation.peerName}</h2>
                  <p className="truncate text-xs text-slate-500">
                    {selectedConversation.channel === "GUEST" ? "Website guest" : roleLabels[selectedConversation.peerRole]}
                    {selectedConversation.channel === "GUEST"
                      ? ` · ${selectedConversation.subject}`
                      : selectedConversation.subject.startsWith("Support ·")
                      ? ` · ${selectedConversation.subject}`
                      : ""}
                  </p>
                </div>
                {!selectedConversation.agentConnected && (selectedConversation.channel === "SELLER" || selectedConversation.channel === "CUSTOMER") ? (
                  <span className="ml-auto rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">Assignment inactive</span>
                ) : null}
              </div>
              <div className="min-h-0 flex-1">
                <SellerAgentChat
                  agentConnected={selectedConversation.agentConnected}
                  participant={participantByRole[identity.role]}
                  participantId={identity.id}
                  peerName={selectedConversation.peerName}
                  resolved={selectedConversation.status === "RESOLVED"}
                  threadId={selectedConversation.id}
                  transport="whatsapp"
                />
              </div>
            </div>
          ) : (
            <div className="hidden h-full min-h-0 items-center justify-center bg-gradient-to-br from-sky-50 to-blue-50 px-6 text-center lg:flex">
              <div>
                <span aria-hidden="true" className="mx-auto flex size-16 items-center justify-center rounded-full bg-sky-100 text-2xl font-bold text-sky-700">W</span>
                <h2 className="mt-4 text-lg font-bold text-slate-800">Your conversations</h2>
                <p className="mt-1 max-w-sm text-sm text-slate-500">Choose a conversation or search for a role-related contact to get started.</p>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
