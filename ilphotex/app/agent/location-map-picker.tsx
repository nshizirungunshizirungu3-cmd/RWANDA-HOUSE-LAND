"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

type Coordinates = [number, number];

const LocationMapCanvas = dynamic(() => import("./location-map-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-500">
      Loading map…
    </div>
  ),
});

export default function LocationMapPicker({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (point: Coordinates | null) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const point: Coordinates | null =
    latitude === null || longitude === null ? null : [latitude, longitude];

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationError("Current location is not available in this browser.");
      return;
    }
    setLocationError("");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange([coords.latitude, coords.longitude]);
        setLocating(false);
      },
      (error) => {
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? "Location access was denied. Allow permission or choose the place on the map."
            : error.code === error.TIMEOUT
              ? "Finding your location timed out. Try again or choose it on the map."
              : "Your location could not be found. Try again or choose it on the map.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 },
    );
  }

  return (
    <div className="space-y-3">
      <button
        className="inline-flex min-h-10 items-center rounded-lg border border-[#1768ac] bg-white px-4 py-2 text-sm font-semibold text-[#1768ac] transition hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60"
        disabled={locating}
        onClick={useCurrentLocation}
        type="button"
      >
        {locating ? "Finding current location…" : "Use current location"}
      </button>
      {locationError ? <p aria-live="polite" className="text-sm text-red-700" role="alert">{locationError}</p> : null}
      <LocationMapCanvas point={point} onPick={onChange} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <p>
          {point
            ? `Selected: ${point[0].toFixed(6)}, ${point[1].toFixed(6)}`
            : "Select the property location on the map or use your current location."}
        </p>
        {point ? (
          <button
            className="font-semibold text-red-700 hover:underline"
            onClick={() => onChange(null)}
            type="button"
          >
            Clear location
          </button>
        ) : null}
      </div>
    </div>
  );
}
