"use client";

import { useEffect, useState } from "react";
import { screeningStageAt } from "@/lib/report/screening-loading";

type ScreeningLoadingStatusProps = {
  /** Address being screened; omit for generic route loading. */
  address?: string;
};

export function ScreeningLoadingStatus({
  address,
}: ScreeningLoadingStatusProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const started = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - started);
    }, 500);
    return () => window.clearInterval(id);
  }, [address]);

  const stage = screeningStageAt(elapsedMs);

  return (
    <div
      className="mt-6 rounded-md border border-border bg-panel px-4 py-5"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p
        className="text-sm font-semibold text-foreground"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Running screening lookup
      </p>
      {address ? (
        <p className="mt-1 text-sm text-muted">{address}</p>
      ) : null}
      <p className="animate-pulse-soft mt-3 text-sm text-accent">{stage}</p>
      <p className="mt-2 text-xs text-muted">
        Public records usually finish within about 45 seconds. Missing sources
        stay unknown — never treated as safe.
      </p>
    </div>
  );
}
