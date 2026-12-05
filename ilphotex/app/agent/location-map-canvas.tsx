"use client";

import {
  CircleMarker,
  MapContainer,
  TileLayer,
  useMapEvents,
  useMap,
} from "react-leaflet";
import { useEffect } from "react";

type Coordinates = [number, number];

function MapClickHandler({ onPick }: { onPick: (point: Coordinates) => void }) {
  useMapEvents({
    click(event) {
      onPick([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}

function RecenterMap({ point }: { point: Coordinates | null }) {
  const map = useMap();
  const latitude = point?.[0];
  const longitude = point?.[1];

  useEffect(() => {
    if (latitude !== undefined && longitude !== undefined) {
      map.setView([latitude, longitude], Math.max(map.getZoom(), 15));
    }
  }, [latitude, longitude, map]);

  return null;
}

export default function LocationMapCanvas({
  point,
  onPick,
}: {
  point: Coordinates | null;
  onPick: (point: Coordinates) => void;
}) {
  const center: Coordinates = point ?? [-1.9441, 30.0619];
  return (
    <MapContainer
      center={center}
      className="h-72 w-full rounded-lg"
      scrollWheelZoom={false}
      zoom={point ? 15 : 12}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <RecenterMap point={point} />
      <MapClickHandler onPick={onPick} />
      {point ? (
        <CircleMarker center={point} pathOptions={{ color: "#073b70" }} radius={9} />
      ) : null}
    </MapContainer>
  );
}
