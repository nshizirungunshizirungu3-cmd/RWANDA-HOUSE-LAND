"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type RequestChange = { key: string; label: string; value: string };
type ProfileChangeRequest = {
  id: string;
  publicId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason: string;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  changes: RequestChange[];
};

function ProfileChangeRequestItem({
  agentId,
  canReview,
  request,
}: {
  agentId: string;
  canReview: boolean;
  request: ProfileChangeRequest;
}) {
  const router = useRouter();
  const [reviewNote, setReviewNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const latitude = request.changes.find((change) => change.key === "latitude")?.value;
  const longitude = request.changes.find((change) => change.key === "longitude")?.value;
  const coordinates =
    latitude && longitude ? `${latitude},${longitude}` : null;
  const googleMapsUrl = coordinates
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`
    : null;
  const openStreetMapUrl =
    latitude && longitude
      ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`
      : null;

  async function review(action: "APPROVE" | "REJECT") {
    setMessage("");
    if (action === "REJECT" && reviewNote.trim().length < 5) {
      setMessage("Enter a rejection reason of at least five characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `/api/admin/agents/${encodeURIComponent(agentId)}/profile-change-requests/${encodeURIComponent(request.id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, reviewNote }),
        },
      );
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to review this request.");
        return;
      }
      router.refresh();
    } catch {
      setMessage("Connection error. The request was not reviewed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            request.status === "PENDING"
              ? "bg-amber-50 text-amber-800"
              : request.status === "APPROVED"
                ? "bg-emerald-50 text-emerald-800"
                : "bg-red-50 text-red-700"
          }`}
        >
          {request.status} · {request.publicId}
        </span>
        <time className="text-xs text-slate-500">
          Requested {new Date(request.createdAt).toLocaleString()}
          {request.reviewedAt
            ? ` · Reviewed ${new Date(request.reviewedAt).toLocaleString()}`
            : ""}
        </time>
      </div>
      <p className="mt-3 text-sm text-slate-700">{request.reason}</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        {request.changes.map((change) => (
          <div className="min-w-0" key={change.key}>
            <dt className="text-xs text-slate-500">{change.label}</dt>
            <dd className="break-words text-sm font-medium text-slate-800">
              {change.value || "Not provided"}
            </dd>
          </div>
        ))}
      </dl>
      {googleMapsUrl && openStreetMapUrl ? (
        <div className="mt-3 flex flex-wrap gap-4 text-xs font-semibold">
          <a
            className="text-[#1768ac] hover:underline"
            href={googleMapsUrl}
            rel="noreferrer"
            target="_blank"
          >
            View requested location in Google Maps
          </a>
          <a
            className="text-[#1768ac] hover:underline"
            href={openStreetMapUrl}
            rel="noreferrer"
            target="_blank"
          >
            OpenStreetMap
          </a>
        </div>
      ) : null}
      {request.reviewNote ? (
        <p className="mt-3 text-xs text-slate-600">
          Review note: {request.reviewNote}
        </p>
      ) : null}
      {request.status === "PENDING" && canReview ? (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-600">
            Review note
            <textarea
              className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 p-3 text-sm"
              maxLength={500}
              onChange={(event) => setReviewNote(event.target.value)}
              value={reviewNote}
            />
          </label>
          {message ? (
            <p aria-live="polite" className="mt-2 text-sm text-red-700" role="status">
              {message}
            </p>
          ) : null}
          {request.status === "PENDING" && !canReview ? (
            <p className="mt-3 text-xs text-amber-800">
              This request is awaiting Super Admin review.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
              disabled={busy}
              onClick={() => void review("REJECT")}
              type="button"
            >
              Reject
            </button>
            <button
              className="rounded-lg bg-[#073b70] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              disabled={busy}
              onClick={() => void review("APPROVE")}
              type="button"
            >
              {busy ? "Saving…" : "Approve changes"}
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

export default function ProfileChangeActions({
  agentId,
  canReview,
  requests,
}: {
  agentId: string;
  canReview: boolean;
  requests: ProfileChangeRequest[];
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-slate-900">
        Profile change requests
      </h2>
      {requests.length ? (
        <ul className="mt-4 space-y-3">
          {requests.map((request) => (
            <ProfileChangeRequestItem
              agentId={agentId}
              canReview={canReview}
              key={request.id}
              request={request}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-500">
          No profile change requests have been submitted.
        </p>
      )}
    </section>
  );
}
