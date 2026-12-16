"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import {
  parseRecentLookups,
  pushRecentLookup,
  RECENT_LOOKUPS_STORAGE_KEY,
  serializeRecentLookups,
  type RecentLookup,
} from "@/lib/report/recent-lookups";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

type RecentLookupsProps = {
  /** When set, record this successful screening on the device. */
  record: { address: string; outcome: ScreeningOutcome } | null;
};

function readStore(): RecentLookup[] {
  if (typeof window === "undefined") return [];
  try {
    return parseRecentLookups(
      window.localStorage.getItem(RECENT_LOOKUPS_STORAGE_KEY),
    );
  } catch {
    return [];
  }
}

function writeStore(entries: RecentLookup[]): void {
  try {
    window.localStorage.setItem(
      RECENT_LOOKUPS_STORAGE_KEY,
      serializeRecentLookups(entries),
    );
  } catch {
    /* private mode / quota — ignore */
  }
}

export function RecentLookups({ record }: RecentLookupsProps) {
  const [entries, setEntries] = useState<RecentLookup[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let next = readStore();
    if (record?.address) {
      next = pushRecentLookup(next, {
        address: record.address,
        outcome: record.outcome,
      });
      writeStore(next);
    }
    setEntries(next);
    setReady(true);
  }, [record?.address, record?.outcome]);

  function clearAll() {
    try {
      window.localStorage.removeItem(RECENT_LOOKUPS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setEntries([]);
  }

  if (!ready || entries.length === 0) return null;

  return (
    <section className="mt-5 border-t border-border pt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          Recent on this device
        </h2>
        <button
          type="button"
          onClick={clearAll}
          className="text-xs font-medium text-muted underline-offset-2 hover:text-accent hover:underline"
        >
          Clear
        </button>
      </div>
      <p className="mb-2 text-xs text-muted">
        Stored in this browser only — not an account history.
      </p>
      <ul className="space-y-1.5">
        {entries.map((entry) => (
          <li
            key={`${entry.address}-${entry.recordedAt}`}
            className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
          >
            <Link
              href={`/report?address=${encodeURIComponent(entry.address)}`}
              className="min-w-0 flex-1 font-medium text-accent underline-offset-2 hover:underline"
            >
              {entry.address}
            </Link>
            <span
              className={`shrink-0 text-xs font-semibold ${OUTCOME_CLASS[entry.outcome]}`}
            >
              {OUTCOME_LABELS[entry.outcome]}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
