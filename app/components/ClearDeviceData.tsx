"use client";

import { useEffect, useState } from "react";
import {
  clearDeviceData,
  hasDeviceData,
  listDeviceDataLabels,
} from "@/lib/report/device-data";

type ClearDeviceDataProps = {
  disabled?: boolean;
};

export function ClearDeviceData({ disabled = false }: ClearDeviceDataProps) {
  const [ready, setReady] = useState(false);
  const [present, setPresent] = useState(false);
  const [labels, setLabels] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    try {
      setPresent(hasDeviceData(window.localStorage));
      setLabels(listDeviceDataLabels(window.localStorage));
    } catch {
      setPresent(false);
      setLabels([]);
    }
    setReady(true);
  }, []);

  if (!ready || !present) return null;

  function onClear() {
    try {
      clearDeviceData(window.localStorage);
    } catch {
      /* private mode — ignore */
    }
    window.location.reload();
  }

  return (
    <section className="mt-6 border-t border-border pt-4">
      <h2
        className="text-sm font-semibold text-foreground"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Device data
      </h2>
      <p className="mt-1 text-xs text-muted">
        On this browser: {labels.join(", ")}. Clearing does not affect public
        records or any account — there is no server history yet.
      </p>
      {confirming ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-sm text-foreground">
            Clear all screening data on this device?
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={onClear}
            className="rounded-md border border-danger/40 bg-background px-3 py-1.5 text-sm font-semibold text-danger transition hover:border-danger disabled:cursor-not-allowed disabled:opacity-50"
          >
            Yes, clear
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setConfirming(false)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setConfirming(true)}
          className="mt-3 text-xs font-medium text-muted underline-offset-2 hover:text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          Clear all on this device
        </button>
      )}
    </section>
  );
}
