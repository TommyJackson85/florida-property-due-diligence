"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { OUTCOME_LABELS } from "@/lib/types/report";
import { TERMS_VERSION } from "@/lib/terms/document";

type ScreeningDisclaimerAckProps = {
  children: ReactNode;
};

/**
 * Requires server-recorded acceptance of the current draft terms
 * before screening lookups. Not a legal signature.
 */
export function ScreeningDisclaimerAck({
  children,
}: ScreeningDisclaimerAckProps) {
  const [acked, setAcked] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/terms", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("status");
        return (await response.json()) as { accepted?: boolean };
      })
      .then((body) => {
        if (!cancelled) setAcked(body.accepted === true);
      })
      .catch(() => {
        if (!cancelled) setAcked(false);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function acknowledge() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: TERMS_VERSION }),
      });
      if (!response.ok) {
        setError("Could not record acceptance of the current draft terms.");
        setAcked(false);
        return;
      }
      setAcked(true);
      window.location.reload();
    } catch {
      setError("Could not record acceptance of the current draft terms.");
      setAcked(false);
    } finally {
      setSaving(false);
    }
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
          underwriting. FEMA and other agencies do not endorse this tool. Verify
          results with a licensed professional.
        </p>
        <p className="mt-2">
          Read the{" "}
          <Link
            href="/terms"
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            draft terms
          </Link>{" "}
          (version {TERMS_VERSION}, pending counsel review).
        </p>
        {error ? <p className="mt-2 text-danger">{error}</p> : null}
        <label className="mt-4 flex items-start gap-2 text-foreground">
          <input
            type="checkbox"
            className="mt-1"
            disabled={saving}
            onChange={(event) => {
              if (event.target.checked) void acknowledge();
            }}
          />
          <span>
            I accept the current draft terms and understand this is a
            public-records screening only, not advice or a determination that a
            property is safe or clear to proceed.
          </span>
        </label>
      </div>
    );
  }

  return <>{children}</>;
}
