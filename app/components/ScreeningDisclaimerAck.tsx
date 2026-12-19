"use client";

import { useEffect, useState, type ReactNode } from "react";
import { OUTCOME_LABELS } from "@/lib/types/report";

const STORAGE_KEY = "fpdd.screeningDisclaimerAck.v1";

type ScreeningDisclaimerAckProps = {
  children: ReactNode;
};

/**
 * Requires an affirmative acknowledgement before screening lookups.
 * Stored on-device only — not a server account or legal signature.
 */
export function ScreeningDisclaimerAck({
  children,
}: ScreeningDisclaimerAckProps) {
  const [acked, setAcked] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setAcked(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      setAcked(false);
    }
    setReady(true);
  }, []);

  function acknowledge() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // private mode — still allow this session
    }
    setAcked(true);
  }

  if (!ready) {
    return (
      <p className="mt-6 text-sm text-muted">Loading screening form…</p>
    );
  }

  if (!acked) {
    return (
      <div className="mt-6 rounded-md border border-border bg-panel px-4 py-4 text-sm text-muted">
        <p className="font-medium text-foreground">Before you run a screening</p>
        <p className="mt-2 leading-relaxed">
          This tool shows public-record findings for Florida addresses only. It
          is informational — not legal, financial, or insurance advice. Outcome
          labels ({OUTCOME_LABELS.continue} / {OUTCOME_LABELS.hold} /{" "}
          {OUTCOME_LABELS.pass}) are screening labels, not clearance or
          underwriting. FEMA and other
          agencies do not endorse this tool. Verify results with a licensed
          professional.
        </p>
        <label className="mt-4 flex items-start gap-2 text-foreground">
          <input
            type="checkbox"
            className="mt-1"
            onChange={(event) => {
              if (event.target.checked) acknowledge();
            }}
          />
          <span>
            I understand this is a public-records screening only and not advice
            or a determination that a property is safe or clear to proceed.
          </span>
        </label>
      </div>
    );
  }

  return <>{children}</>;
}
