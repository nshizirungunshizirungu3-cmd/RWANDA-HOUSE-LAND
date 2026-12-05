"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function SupportTicketForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    try {
      const response = await fetch("/api/agent/support", {
        method: "POST",
        body: formData,
      });
      const result: { error?: string; threadId?: string } = await response.json();
      if (!response.ok || !result.threadId) {
        setMessage(result.error ?? "Unable to submit your support request.");
        return;
      }
      router.push(`/agent/messages/${encodeURIComponent(result.threadId)}`);
      router.refresh();
    } catch {
      setMessage("Connection error. Your support request was not sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2"
      onSubmit={submit}
    >
      <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
        Subject
        <input
          className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"
          maxLength={160}
          minLength={3}
          name="subject"
          required
        />
      </label>
      <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
        Describe the issue
        <textarea
          className="mt-1 min-h-32 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal"
          maxLength={5000}
          minLength={10}
          name="message"
          required
        />
      </label>
      <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
        Attach documents or photos (optional)
        <input
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-normal file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#073b70]"
          multiple
          name="attachments"
          type="file"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Up to 5 PDF or image files; 4 MB per file and 10 MB total.
        </span>
      </label>
      {message ? (
        <p aria-live="polite" className="text-sm text-red-700 sm:col-span-2" role="alert">
          {message}
        </p>
      ) : null}
      <div className="flex justify-end sm:col-span-2">
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? "Sending…" : "Create support ticket"}
        </button>
      </div>
    </form>
  );
}

export function AgentReplyForm({ threadId }: { threadId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const text = formData.get("message")?.toString() ?? "";
    try {
      const response = await fetch(
        `/api/agent/messages/${encodeURIComponent(threadId)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text }),
        },
      );
      const result: { error?: string; warning?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to send your reply.");
        return;
      }
      formElement.reset();
      setMessage(result.warning ?? "Reply sent.");
      router.refresh();
      window.setTimeout(() => setMessage(""), 3000);
    } catch {
      setMessage("Connection error. Your reply was not sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mt-5 grid gap-3" onSubmit={submit}>
      <label className="text-sm font-semibold text-slate-700">
        Reply
        <textarea
          className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal"
          maxLength={5000}
          minLength={1}
          name="message"
          required
        />
      </label>
      {message ? (
        <p aria-live="polite" className="text-xs text-slate-600" role="status">
          {message}
        </p>
      ) : null}
      <div className="flex justify-end">
        <button
          className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={busy}
          type="submit"
        >
          {busy ? "Sending…" : "Send reply"}
        </button>
      </div>
    </form>
  );
}
