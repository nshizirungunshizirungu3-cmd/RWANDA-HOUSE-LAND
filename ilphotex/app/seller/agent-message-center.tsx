"use client";

import { useState } from "react";
import SellerAgentChat from "./support-chat";

export type AgentMessageConversation = {
  id: string;
  subject: string;
  status: string;
  updatedAt: string;
  peerName: string;
  preview: string;
  messageCount: number;
  agentConnected?: boolean;
};

function formatUpdatedAt(value: string) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

export default function AgentMessageCenter({
  participant,
  participantId,
  conversations,
  agentConnected = true,
}: {
  participant: "seller" | "agent" | "customer";
  participantId: string;
  conversations: AgentMessageConversation[];
  agentConnected?: boolean;
}) {
  const [selectedId, setSelectedId] = useState(conversations[0]?.id ?? "");
  const selected = conversations.find((item) => item.id === selectedId) ?? null;

  if (!conversations.length) {
    return (
      <section className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <div>
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-blue-50 text-[#1768ac]">
            <svg aria-hidden="true" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
              <path d="M4 5.5h16v11H9l-5 3v-14Z" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M8 9h8M8 13h5" strokeLinecap="round" />
            </svg>
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">No conversations yet</h3>
        </div>
      </section>
    );
  }

  return (
    <section className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:min-h-[680px] lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside aria-label="Conversations" className="border-b border-slate-200 bg-white lg:border-b-0 lg:border-r">
        <div className="border-b border-slate-100 px-4 py-4">
          <h2 className="font-bold text-slate-900">Conversations</h2>
          <p className="mt-1 text-xs text-slate-500">{conversations.length} total</p>
        </div>
        <nav className="flex max-h-72 overflow-x-auto lg:max-h-[680px] lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
          {conversations.map((conversation) => {
            const isSelected = selected?.id === conversation.id;
            return (
              <button
                aria-current={isSelected ? "true" : undefined}
                className={`min-w-64 border-b border-slate-100 p-4 text-left transition hover:bg-blue-50/60 lg:min-w-0 ${
                  isSelected ? "bg-blue-50/80" : "bg-white"
                }`}
                key={conversation.id}
                onClick={() => setSelectedId(conversation.id)}
                type="button"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#128c7e] text-sm font-bold text-white">
                    {conversation.peerName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-slate-900">{conversation.peerName}</span>
                      <time className="shrink-0 text-[10px] text-slate-400">{formatUpdatedAt(conversation.updatedAt)}</time>
                    </span>
                    <span className="mt-1 block truncate text-xs font-medium text-slate-600">{conversation.subject}</span>
                    <span className="mt-1 block truncate text-xs text-slate-500">{conversation.preview || "No messages yet"}</span>
                    <span className="mt-2 inline-flex items-center gap-1.5">
                      <span className={`size-1.5 rounded-full ${conversation.status === "RESOLVED" ? "bg-slate-400" : "bg-emerald-500"}`} />
                      <span className="text-[10px] text-slate-500">{conversation.status.replaceAll("_", " ")} · {conversation.messageCount} messages</span>
                    </span>
                  </span>
                </div>
              </button>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0 p-2 sm:p-3">
        {selected ? (
          <SellerAgentChat
            key={selected.id}
            participant={participant}
            participantId={participantId}
            peerName={selected.peerName}
            resolved={selected.status === "RESOLVED"}
            threadId={selected.id}
            agentConnected={selected.agentConnected ?? agentConnected}
          />
        ) : null}
      </div>
    </section>
  );
}
