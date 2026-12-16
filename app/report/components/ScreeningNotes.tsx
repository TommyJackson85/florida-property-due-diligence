"use client";

import { useEffect, useState } from "react";
import {
  noteForAddress,
  parseScreeningNotes,
  SCREENING_NOTES_MAX_LENGTH,
  SCREENING_NOTES_STORAGE_KEY,
  serializeScreeningNotes,
  setScreeningNote,
  type ScreeningNotesStore,
} from "@/lib/report/screening-notes";

type ScreeningNotesProps = {
  address: string;
};

function readStore(): ScreeningNotesStore {
  if (typeof window === "undefined") return { byAddress: {} };
  try {
    return parseScreeningNotes(
      window.localStorage.getItem(SCREENING_NOTES_STORAGE_KEY),
    );
  } catch {
    return { byAddress: {} };
  }
}

function writeStore(store: ScreeningNotesStore): void {
  try {
    window.localStorage.setItem(
      SCREENING_NOTES_STORAGE_KEY,
      serializeScreeningNotes(store),
    );
  } catch {
    /* private mode / quota — ignore */
  }
}

export function ScreeningNotes({ address }: ScreeningNotesProps) {
  const [value, setValue] = useState("");
  const [ready, setReady] = useState(false);
  const [savedHint, setSavedHint] = useState(false);

  useEffect(() => {
    setValue(noteForAddress(readStore(), address));
    setReady(true);
    setSavedHint(false);
  }, [address]);

  function persist(next: string) {
    setValue(next);
    writeStore(setScreeningNote(readStore(), address, next));
    setSavedHint(true);
  }

  function onClear() {
    persist("");
  }

  return (
    <section className="mt-5 border-t border-border pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          Notes on this device
        </h3>
        {ready && value.trim() ? (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-muted underline-offset-2 hover:text-accent hover:underline"
          >
            Clear note
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-muted">
        Personal working notes for this address — not findings, not shared, and
        never treated as clearance.
        {ready && savedHint ? " Saved locally." : null}
      </p>
      <label className="mt-2 block">
        <span className="sr-only">Screening notes for {address}</span>
        <textarea
          value={value}
          disabled={!ready}
          maxLength={SCREENING_NOTES_MAX_LENGTH}
          rows={3}
          placeholder="e.g. ask seller for reserve study PDF…"
          onChange={(event) => persist(event.target.value)}
          className="w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:opacity-60"
        />
      </label>
      <p className="mt-1 text-right text-xs text-muted">
        {value.length}/{SCREENING_NOTES_MAX_LENGTH}
      </p>
    </section>
  );
}
