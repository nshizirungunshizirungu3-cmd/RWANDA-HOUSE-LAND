"use client";

import { useEffect, useRef } from "react";

export default function TrackListingView({ listingId }: { listingId: string }) {
  const recorded = useRef(false);

  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    void fetch(`/api/listings/${encodeURIComponent(listingId)}/views`, { method: "POST" })
      .then((response) => {
        if (!response.ok) console.error("Could not record listing view.", response.status);
      })
      .catch((error: unknown) => {
        console.error("Could not record listing view.", error);
      });
  }, [listingId]);

  return null;
}
