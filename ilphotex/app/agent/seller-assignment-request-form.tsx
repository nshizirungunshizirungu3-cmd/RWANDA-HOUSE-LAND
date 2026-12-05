"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type AssignmentRequest = {
  id: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  requestedAt: string;
  respondedAt: string | null;
  seller: { publicId: string; name: string };
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-RW", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  }).format(new Date(value));
}

export default function AgentSellerAssignmentRequestForm() {
  const [sellerId, setSellerId] = useState("");
  const [requests, setRequests] = useState<AssignmentRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRequests = useCallback(async () => {
    try {
      const response = await fetch("/api/agent/seller-assignment-requests", { cache: "no-store" });
      const result = await response.json() as { requests?: AssignmentRequest[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not load assignment requests.");
      setRequests(result.requests ?? []);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load assignment requests.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/agent/seller-assignment-requests", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { requests?: AssignmentRequest[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load assignment requests.");
        if (active) {
          setRequests(result.requests ?? []);
          setError("");
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load assignment requests.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/agent/seller-assignment-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId }),
      });
      const result = await response.json() as {
        error?: string;
        alreadyPending?: boolean;
        seller?: { publicId: string; name: string };
      };
      if (!response.ok) throw new Error(result.error ?? "Could not send the assignment request.");
      setNotice(
        result.alreadyPending
          ? "Request already pending."
          : "Request sent.",
      );
      setSellerId("");
      await loadRequests();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not send the assignment request.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h3 className="text-base font-bold text-slate-900">Request a Seller assignment</h3>
        </div>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitRequest}>
          <label className="sr-only" htmlFor="seller-assignment-id">Seller ID</label>
          <input
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm outline-none transition focus:border-[#1768ac] focus:ring-2 focus:ring-blue-100"
            id="seller-assignment-id"
            maxLength={100}
            onChange={(event) => setSellerId(event.target.value)}
            placeholder="Enter Seller ID"
            required
            value={sellerId}
          />
          <button
            className="min-h-12 rounded-xl bg-[#1768ac] px-5 text-sm font-bold text-white transition hover:bg-[#12558e] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting || !sellerId.trim()}
            type="submit"
          >
            {isSubmitting ? "Sending request…" : "Request assignment"}
          </button>
        </form>
        {error ? <p aria-live="polite" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
        {notice ? <p aria-live="polite" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p> : null}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-slate-900">Assignment request history</h3>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1768ac]">{requests.length} requests</span>
        </div>
        {isLoading ? (
          <p className="px-5 py-8 text-sm text-slate-500">Loading requests…</p>
        ) : requests.length ? (
          <div className="divide-y divide-slate-100">
            {requests.map((item) => (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" key={item.id}>
                <div>
                  <p className="font-semibold text-slate-900">{item.seller.name}</p>
                  <p className="mt-1 text-xs text-slate-500">Seller ID: {item.seller.publicId} · Requested {formatDate(item.requestedAt)}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                  item.status === "PENDING" ? "bg-amber-50 text-amber-800" :
                    item.status === "ACCEPTED" ? "bg-emerald-50 text-emerald-800" :
                      "bg-slate-100 text-slate-600"
                }`}>
                  {item.status === "PENDING" ? "Awaiting Seller" : item.status === "ACCEPTED" ? "Approved" : "Declined"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-slate-500">You have not requested a Seller assignment yet.</p>
        )}
      </section>
    </div>
  );
}
