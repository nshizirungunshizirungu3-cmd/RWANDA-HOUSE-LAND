"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function SupportThreadActions({
  threadId,
  initialStatus,
  assignedAdminId,
  supportStaff,
}: {
  threadId: string;
  initialStatus: string;
  assignedAdminId: string | null;
  supportStaff: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [assignee, setAssignee] = useState(assignedAdminId ?? "");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function updateAssignment() {
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/admin/messages/${encodeURIComponent(threadId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assignedAdminId: assignee || null }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to assign this conversation.");
        return;
      }
      setNotice("Support staff assignment saved.");
      router.refresh();
    } catch {
      setError("Connection error. The assignment was not saved.");
    } finally {
      setIsSaving(false);
    }
  }

  async function updateStatus() {
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/admin/messages/${encodeURIComponent(threadId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to update the conversation.");
        return;
      }
      setNotice("Conversation status updated.");
      router.refresh();
    } catch {
      setError("Connection error. The conversation was not updated.");
    } finally {
      setIsSaving(false);
    }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/admin/messages/${encodeURIComponent(threadId)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message }),
        },
      );
      const result: { error?: string; warning?: string; emailStatus?: string } =
        await response.json();
      if (!response.ok) {
        setError(result.error ?? "Unable to save the reply.");
        return;
      }
      setMessage("");
      setNotice(
        result.emailStatus === "SENT"
          ? "Reply saved and emailed to the sender."
          : result.emailStatus === "NOT_REQUIRED"
            ? "Reply saved in the inbox. Email notifications are disabled in System Settings."
            : `Reply saved in the inbox. Email was not delivered: ${result.warning ?? "check the email settings."}`,
      );
      router.refresh();
    } catch {
      setError("Connection error. The reply was not saved.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="block text-xs font-semibold text-slate-600">
          Assigned support staff
          <select
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            onChange={(event) => setAssignee(event.target.value)}
            value={assignee}
          >
            <option value="">Unassigned</option>
            {supportStaff.map((staff) => (
              <option key={staff.id} value={staff.id}>
                {staff.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-[#1768ac] hover:bg-blue-50 disabled:opacity-60"
          disabled={isSaving}
          onClick={() => void updateAssignment()}
          type="button"
        >
          Save assignment
        </button>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-600">
          Status
          <select
            className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            onChange={(event) => setStatus(event.target.value)}
            value={status}
          >
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </label>
        <button
          className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-[#1768ac] hover:bg-blue-50 disabled:opacity-60"
          disabled={isSaving}
          onClick={() => void updateStatus()}
          type="button"
        >
          Save status
        </button>
      </div>
      <form className="border-t border-slate-100 pt-4" onSubmit={sendReply}>
        <label className="block text-xs font-semibold text-slate-600">
          Reply
          <textarea
            className="mt-1.5 min-h-32 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal"
            maxLength={5000}
            minLength={1}
            onChange={(event) => setMessage(event.target.value)}
            required
            value={message}
          />
        </label>
        <button
          className="mt-2 w-full rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0b4d8c] disabled:opacity-60"
          disabled={isSaving}
          type="submit"
        >
          {isSaving ? "Saving…" : "Save reply and email"}
        </button>
      </form>
      {error ? (
        <p aria-live="polite" className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p aria-live="polite" className="text-sm text-slate-700" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
