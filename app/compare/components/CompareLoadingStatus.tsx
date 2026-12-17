"use client";

import { useEffect, useState } from "react";
import { screeningStageAt } from "@/lib/report/screening-loading";

type CompareLoadingStatusProps = {
  addressA?: string;
  addressB?: string;
};

export function CompareLoadingStatus({
  addressA,
  addressB,
}: CompareLoadingStatusProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const started = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - started);
    }, 500);
    return () => window.clearInterval(id);
  }, [addressA, addressB]);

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
        Comparing screenings
      </p>
      {addressA || addressB ? (
        <ul className="mt-2 space-y-1 text-sm text-muted">
          {addressA ? <li>A — {addressA}</li> : null}
          {addressB ? <li>B — {addressB}</li> : null}
        </ul>
      ) : null}
      <p className="animate-pulse-soft mt-3 text-sm text-accent">{stage}</p>
      <p className="mt-2 text-xs text-muted">
        Both public-record assembles run in parallel and usually finish within
        about 45 seconds. Missing sources stay unknown — never treated as safe.
      </p>
    </div>
  );
}
