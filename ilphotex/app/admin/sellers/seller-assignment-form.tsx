"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type AgentOption = { id: string; name: string };

export default function SellerAssignmentForm({
  sellerId,
  currentAgentId,
  agents,
  disabled,
}: {
  sellerId: string;
  currentAgentId: string | null;
  agents: AgentOption[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [agentId, setAgentId] = useState(currentAgentId ?? "");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/admin/sellers/${encodeURIComponent(sellerId)}/assignment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId: agentId || null }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to update the assignment.");
        return;
      }
      setMessage("Agent assignment saved.");
      router.refresh();
    } catch {
      setMessage("A connection error occurred. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
      <label
        className="block text-xs font-semibold text-slate-600"
        htmlFor={`seller-agent-${sellerId}`}
      >
        Assigned agent
      </label>
      <select
        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#1768ac] focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100"
        disabled={disabled || isSubmitting}
        id={`seller-agent-${sellerId}`}
        onChange={(event) => setAgentId(event.target.value)}
        value={agentId}
      >
        <option value="">No agent assigned</option>
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name}
          </option>
        ))}
      </select>
      <button
        className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0b4d8c] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={disabled || isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Saving…" : "Save assignment"}
      </button>
      {disabled ? (
        <p className="text-xs text-amber-800">
          Approve this seller before assigning an agent.
        </p>
      ) : null}
      {message ? (
        <p
          aria-live="polite"
          className={`text-xs ${
            message.startsWith("Agent assignment")
              ? "text-emerald-700"
              : "text-red-700"
          }`}
          role="status"
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}
