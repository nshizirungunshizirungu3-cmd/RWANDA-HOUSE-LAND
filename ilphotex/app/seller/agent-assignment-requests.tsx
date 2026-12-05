"use client";

import { useCallback, useEffect, useState } from "react";

type AssignmentRequest = {
  id: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  requestedAt: string;
  respondedAt: string | null;
  agent: { publicId: string; name: string };
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

export default function SellerAgentAssignmentRequests() {
  const [requests, setRequests] = useState<AssignmentRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyRequestId, setBusyRequestId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      const response = await fetch("/api/seller/agent-assignment-requests", { cache: "no-store" });
      const result = await response.json() as { requests?: AssignmentRequest[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not load Agent requests.");
      setRequests(result.requests ?? []);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Agent requests.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/seller/agent-assignment-requests", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { requests?: AssignmentRequest[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load Agent requests.");
        if (active) {
          setRequests(result.requests ?? []);
          setError("");
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load Agent requests.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function respond(requestId: string, decision: "accept" | "decline") {
    setBusyRequestId(requestId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/seller/agent-assignment-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save your decision.");
      setNotice(decision === "accept" ? "Approved." : "Declined.");
      await loadRequests();
    } catch (responseError) {
      setError(responseError instanceof Error ? responseError.message : "Could not save your decision.");
    } finally {
      setBusyRequestId("");
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="font-bold text-slate-900">Agent assignment requests</h3>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1768ac]">
          {requests.filter((item) => item.status === "PENDING").length} awaiting you
        </span>
      </div>
      {error ? <p aria-live="polite" className="mx-5 mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      {notice ? <p aria-live="polite" className="mx-5 mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p> : null}
      {isLoading ? (
        <p className="px-5 py-8 text-sm text-slate-500">Loading Agent requests…</p>
      ) : requests.length ? (
        <div className="divide-y divide-slate-100">
          {requests.map((item) => (
            <article className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
              <div>
                <p className="font-semibold text-slate-900">{item.agent.name}</p>
                <p className="mt-1 text-xs text-slate-500">Agent ID: {item.agent.publicId} · Requested {formatDate(item.requestedAt)}</p>
                <span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                  item.status === "PENDING" ? "bg-amber-50 text-amber-800" :
                    item.status === "ACCEPTED" ? "bg-emerald-50 text-emerald-800" :
                      "bg-slate-100 text-slate-600"
                }`}>
                  {item.status === "PENDING" ? "Needs your decision" : item.status === "ACCEPTED" ? "Approved" : "Declined"}
                </span>
              </div>
              {item.status === "PENDING" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    className="min-h-10 rounded-lg bg-[#1768ac] px-4 text-sm font-bold text-white hover:bg-[#12558e] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={Boolean(busyRequestId)}
                    onClick={() => void respond(item.id, "accept")}
                    type="button"
                  >
                    {busyRequestId === item.id ? "Saving…" : "Approve Agent"}
                  </button>
                  <button
                    className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={Boolean(busyRequestId)}
                    onClick={() => void respond(item.id, "decline")}
                    type="button"
                  >
                    Decline
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-slate-500">There are no Agent assignment requests for your account.</p>
      )}
    </section>
  );
}
