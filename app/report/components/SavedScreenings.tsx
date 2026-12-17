"use client";

import { useEffect, useState } from "react";
import {
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import {
  findSavedScreening,
  parseSavedScreenings,
  refreshSavedOutcome,
  removeSavedScreening,
  renameSavedScreening,
  SAVED_SCREENING_LABEL_MAX,
  SAVED_SCREENINGS_STORAGE_KEY,
  saveScreening,
  serializeSavedScreenings,
  type SavedScreening,
} from "@/lib/report/saved-screenings";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

type SavedScreeningsProps = {
  /** Successful screening currently on screen, if any. */
  current: { address: string; outcome: ScreeningOutcome } | null;
  onSelectAddress?: (address: string) => void;
  disabled?: boolean;
};

function readStore(): SavedScreening[] {
  if (typeof window === "undefined") return [];
  try {
    return parseSavedScreenings(
      window.localStorage.getItem(SAVED_SCREENINGS_STORAGE_KEY),
    );
  } catch {
    return [];
  }
}

function writeStore(entries: SavedScreening[]): void {
  try {
    window.localStorage.setItem(
      SAVED_SCREENINGS_STORAGE_KEY,
      serializeSavedScreenings(entries),
    );
  } catch {
    /* private mode / quota — ignore */
  }
}

export function SavedScreenings({
  current,
  onSelectAddress,
  disabled = false,
}: SavedScreeningsProps) {
  const [entries, setEntries] = useState<SavedScreening[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let next = readStore();
    if (current?.address) {
      const refreshed = refreshSavedOutcome(next, {
        address: current.address,
        outcome: current.outcome,
      });
      if (refreshed !== next) {
        writeStore(refreshed);
        next = refreshed;
      }
    }
    setEntries(next);
    setReady(true);
  }, [current?.address, current?.outcome]);

  const currentSaved = current
    ? findSavedScreening(entries, current.address)
    : null;

  function commit(next: SavedScreening[]) {
    writeStore(next);
    setEntries(next);
  }

  function onSave() {
    if (!current) return;
    commit(
      saveScreening(entries, {
        address: current.address,
        outcome: current.outcome,
        label: "",
      }),
    );
  }

  function onRename(label: string) {
    if (!current) return;
    commit(renameSavedScreening(entries, current.address, label));
  }

  function onRemove(address: string) {
    commit(removeSavedScreening(entries, address));
  }

  function clearAll() {
    try {
      window.localStorage.removeItem(SAVED_SCREENINGS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setEntries([]);
  }

  if (!ready) return null;
  if (!current && entries.length === 0) return null;

  return (
    <section className="mt-5 border-t border-border pt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          Saved on this device
        </h2>
        {entries.length > 0 ? (
          <button
            type="button"
            onClick={clearAll}
            disabled={disabled}
            className="text-xs font-medium text-muted underline-offset-2 hover:text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear saved
          </button>
        ) : null}
      </div>
      <p className="mb-2 text-xs text-muted">
        Pinned screenings stay after recent lookups roll off. Stored in this
        browser only — not an account.
      </p>

      {current ? (
        currentSaved ? (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Name for this saved screening</span>
              <input
                type="text"
                value={currentSaved.label}
                maxLength={SAVED_SCREENING_LABEL_MAX}
                disabled={disabled}
                placeholder="Optional name"
                onChange={(event) => onRename(event.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:opacity-60"
              />
            </label>
            <button
              type="button"
              onClick={() => onRemove(current.address)}
              disabled={disabled}
              className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSave}
            disabled={disabled}
            className="mb-3 rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save this screening
          </button>
        )
      ) : null}

      {entries.length > 0 ? (
        <ul className="space-y-1.5">
          {entries.map((entry) => (
            <li
              key={`${entry.address}-${entry.savedAt}`}
              className="flex flex-wrap items-baseline justify-between gap-2 text-sm"
            >
              <button
                type="button"
                disabled={disabled || !onSelectAddress}
                onClick={() => onSelectAddress?.(entry.address)}
                className="min-w-0 flex-1 text-left font-medium text-accent underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {entry.label ? (
                  <>
                    {entry.label}
                    <span className="mt-0.5 block text-xs font-normal text-muted">
                      {entry.address}
                    </span>
                  </>
                ) : (
                  entry.address
                )}
              </button>
              <span
                className={`shrink-0 text-xs font-semibold ${OUTCOME_CLASS[entry.outcome]}`}
              >
                {OUTCOME_LABELS[entry.outcome]}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
