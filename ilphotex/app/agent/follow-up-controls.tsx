"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type FollowUpTarget = { id: string; label: string };

export function FollowUpScheduler({
  targetType,
  targets,
}: {
  targetType: "sellerAssignmentId" | "customerInquiryId";
  targets: FollowUpTarget[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const dueAt = form.get("dueAt")?.toString() ?? "";
    const note = form.get("note")?.toString() ?? "";
    const targetId = form.get("targetId")?.toString() ?? "";
    const dueDate = new Date(dueAt);
    if (!dueAt || Number.isNaN(dueDate.getTime())) {
      setMessage("Choose a valid follow-up date.");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/agent/follow-ups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [targetType]: targetId,
          dueAt: dueDate.toISOString(),
          note,
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to save this reminder.");
        return;
      }
      formElement.reset();
      setMessage("Reminder saved.");
      router.refresh();
      window.setTimeout(() => setMessage(""), 3000);
    } catch {
      setMessage("Connection error. The reminder was not saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!targets.length) {
    return (
      <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
        No assigned records are available for follow-up reminders.
      </p>
    );
  }

  return (
    <form
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2"
      onSubmit={submit}
    >
      <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
        Seller or customer
        <select
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"
          name="targetId"
          required
        >
          <option value="">Choose a record</option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-600">
        Follow-up date and time
        <input
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"
          name="dueAt"
          required
          type="datetime-local"
        />
      </label>
      <label className="text-xs font-semibold text-slate-600">
        Reminder note
        <input
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"
          maxLength={500}
          minLength={3}
          name="note"
          placeholder="What should you follow up about?"
          required
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <p
          aria-live="polite"
          className={`min-h-5 text-xs ${message.startsWith("Connection") || message.startsWith("Unable") ? "text-red-700" : "text-emerald-700"}`}
          role={message.startsWith("Unable") ? "alert" : "status"}
        >
          {message}
        </p>
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? "Saving…" : "Schedule follow-up"}
        </button>
      </div>
    </form>
  );
}

export function FollowUpCompleteButton({ followUpId }: { followUpId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function complete() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/agent/follow-ups/${encodeURIComponent(followUpId)}`,
        { method: "PATCH" },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to complete this reminder.");
        return;
      }
      setMessage("Reminder completed.");
      router.refresh();
    } catch {
      setMessage("Connection error. The reminder was not updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
        disabled={busy}
        onClick={() => void complete()}
        type="button"
      >
        {busy ? "Updating…" : "Mark complete"}
      </button>
      {message ? (
        <span aria-live="polite" className="text-xs text-slate-600" role="status">
          {message}
        </span>
      ) : null}
    </div>
  );
}
