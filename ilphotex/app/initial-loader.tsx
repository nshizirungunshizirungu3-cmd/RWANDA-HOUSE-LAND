"use client";

import { useEffect, useState } from "react";
import LoadingIndicator from "./loading-indicator";

export default function InitialLoader() {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setIsLoading(false), 1000);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return isLoading ? <LoadingIndicator /> : null;
}
