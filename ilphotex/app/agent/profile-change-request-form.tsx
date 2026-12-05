"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import LocationMapPicker from "./location-map-picker";

type LocationRequestFields = {
  email: string;
  country: string;
  province: string;
  district: string;
  sector: string;
  cell: string;
  village: string;
  referralSource: string;
  latitude: number | null;
  longitude: number | null;
};

type RequestSummary = {
  id: string;
  publicId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason: string;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  changes: { label: string; value: string }[];
};

const textFields: {
  key: Exclude<keyof LocationRequestFields, "latitude" | "longitude">;
  label: string;
  type?: "email" | "text";
}[] = [
  { key: "email", label: "Email address", type: "email" },
  { key: "country", label: "Country" },
  { key: "province", label: "Province" },
  { key: "district", label: "District" },
  { key: "sector", label: "Sector" },
  { key: "cell", label: "Cell" },
  { key: "village", label: "Village" },
  { key: "referralSource", label: "Registration source" },
];

const fieldClass =
  "mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm";

function mapLinks(latitude: number, longitude: number) {
  const coordinates = `${latitude},${longitude}`;
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`,
    openStreetMap: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`,
  };
}

export default function AgentProfileChangeRequestForm({
  initial,
  requests,
}: {
  initial: LocationRequestFields;
  requests: RequestSummary[];
}) {
  const router = useRouter();
  const [point, setPoint] = useState<[number, number] | null>(
    initial.latitude === null || initial.longitude === null
      ? null
      : [initial.latitude, initial.longitude],
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const hasPendingRequest = requests.some(
    (request) => request.status === "PENDING",
  );
  const links = point ? mapLinks(point[0], point[1]) : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const changes: Record<string, string | number | null> = {};

    for (const field of textFields) {
      const value = formData.get(field.key)?.toString().trim() ?? "";
      const currentValue = initial[field.key].trim();
      if (value !== currentValue) {
        changes[field.key] = value || null;
      }
    }

    const latitude = point?.[0] ?? null;
    const longitude = point?.[1] ?? null;
    if (
      latitude !== initial.latitude ||
      longitude !== initial.longitude
    ) {
      changes.latitude = latitude;
      changes.longitude = longitude;
    }

    if (!Object.keys(changes).length) {
      setMessage("Make at least one profile change before submitting.");
      return;
    }

    const reason = formData.get("reason")?.toString().trim() ?? "";
    setBusy(true);
    try {
      const response = await fetch("/api/agent/profile-change-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes, reason }),
      });
      const result: { error?: string; reference?: string } = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to submit your profile change request.");
        return;
      }
      setMessage(
        result.reference
          ? `Request ${result.reference} submitted for review.`
          : "Profile change request submitted for review.",
      );
      router.refresh();
    } catch {
      setMessage("Connection error. Your request was not submitted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <h3 className="text-base font-bold text-slate-900">
          Request other profile changes
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Super Admin approval is required before these details are changed.
        </p>
      </div>

      <form className="mt-5 space-y-5" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          {textFields.map((field) => (
            <label className="text-xs font-semibold text-slate-600" key={field.key}>
              {field.label}
              <input
                className={fieldClass}
                defaultValue={initial[field.key]}
                maxLength={field.key === "email" ? 254 : 100}
                name={field.key}
                type={field.type ?? "text"}
              />
            </label>
          ))}
        </div>

        <div>
          <h4 className="text-sm font-bold text-slate-800">Precise location</h4>
          <p className="mb-3 mt-1 text-xs text-slate-500">
            Select the location on the map. The coordinates will be sent for approval.
          </p>
          <LocationMapPicker
            latitude={point?.[0] ?? null}
            longitude={point?.[1] ?? null}
            onChange={setPoint}
          />
          {links ? (
            <div className="mt-2 flex flex-wrap gap-4 text-xs font-semibold">
              <a
                className="text-[#1768ac] hover:underline"
                href={links.google}
                rel="noreferrer"
                target="_blank"
              >
                Open in Google Maps
              </a>
              <a
                className="text-[#1768ac] hover:underline"
                href={links.openStreetMap}
                rel="noreferrer"
                target="_blank"
              >
                Open in OpenStreetMap
              </a>
            </div>
          ) : null}
        </div>

        <label className="block text-xs font-semibold text-slate-600">
          Reason for this request
          <textarea
            className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
            maxLength={500}
            minLength={5}
            name="reason"
            required
          />
        </label>

        {message ? (
          <p aria-live="polite" className="text-sm text-slate-700" role="status">
            {message}
          </p>
        ) : null}
        <div className="flex justify-end">
          <button
            className="rounded-lg bg-[#073b70] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy || hasPendingRequest}
            type="submit"
          >
            {hasPendingRequest
              ? "Request pending review"
              : busy
                ? "Submitting…"
                : "Submit for approval"}
          </button>
        </div>
      </form>

      {requests.length ? (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h4 className="text-sm font-bold text-slate-800">Request history</h4>
          <ul className="mt-3 divide-y divide-slate-100">
            {requests.map((request) => (
              <li className="py-3 first:pt-0 last:pb-0" key={request.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    {request.status.replaceAll("_", " ")} · {request.publicId}
                  </span>
                  <time className="text-xs text-slate-500">
                    Submitted {new Date(request.createdAt).toLocaleDateString()}
                    {request.reviewedAt
                      ? ` · Reviewed ${new Date(request.reviewedAt).toLocaleDateString()}`
                      : ""}
                  </time>
                </div>
                <p className="mt-1 text-xs text-slate-600">{request.reason}</p>
                {request.changes.length ? (
                  <ul className="mt-2 space-y-1 text-xs text-slate-500">
                    {request.changes.map((change) => (
                      <li key={change.label}>
                        {change.label}: {change.value || "Not provided"}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {request.reviewNote ? (
                  <p className="mt-2 text-xs text-slate-600">
                    Admin note: {request.reviewNote}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
