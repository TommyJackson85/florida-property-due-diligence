"use client";

import { useEffect, useState } from "react";
import type { ChecklistItem } from "@/lib/types/report";
import {
  CHECKLIST_PROGRESS_STORAGE_KEY,
  checkedIdsForAddress,
  clearChecklistProgressForAddress,
  parseChecklistProgress,
  serializeChecklistProgress,
  toggleChecklistItem,
  type ChecklistProgressStore,
} from "@/lib/report/checklist-progress";

type ChecklistSectionProps = {
  checklist: ChecklistItem[];
  /** Geocoded / report address used as the localStorage key. */
  address: string;
};

function readStore(): ChecklistProgressStore {
  if (typeof window === "undefined") {
    return { byAddress: {} };
  }
  try {
    return parseChecklistProgress(
      window.localStorage.getItem(CHECKLIST_PROGRESS_STORAGE_KEY),
    );
  } catch {
    return { byAddress: {} };
  }
}

function writeStore(store: ChecklistProgressStore): void {
  try {
    window.localStorage.setItem(
      CHECKLIST_PROGRESS_STORAGE_KEY,
      serializeChecklistProgress(store),
    );
  } catch {
    /* private mode / quota — ignore */
  }
}

export function ChecklistSection({ checklist, address }: ChecklistSectionProps) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const store = readStore();
    setChecked(checkedIdsForAddress(store, address));
    setReady(true);
  }, [address]);

  function onToggle(itemId: string) {
    const nextStore = toggleChecklistItem(readStore(), address, itemId);
    writeStore(nextStore);
    setChecked(checkedIdsForAddress(nextStore, address));
  }

  function onClear() {
    const nextStore = clearChecklistProgressForAddress(readStore(), address);
    writeStore(nextStore);
    setChecked(new Set());
  }

  const checkedCount = checklist.filter((item) => checked.has(item.id)).length;

  return (
    <section className="mt-5 border-t border-border pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          Document-request checklist
        </h3>
        {ready && checkedCount > 0 ? (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-muted underline-offset-2 hover:text-accent hover:underline"
          >
            Clear marks
          </button>
        ) : null}
      </div>
      {checklist.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Run a screening lookup to generate document requests from findings.
          Items are derived only from evidence gaps — never shown as cleared.
        </p>
      ) : (
        <>
          <p className="mt-2 text-xs text-muted">
            {checklist.length} request{checklist.length === 1 ? "" : "s"} derived
            from findings — not a clearance list. Marks stay on this device only
            and never clear a finding.
            {ready && checkedCount > 0
              ? ` ${checkedCount} marked requested.`
              : null}
          </p>
          <ul className="mt-3 space-y-2 text-sm text-foreground">
            {checklist.map((item) => {
              const isChecked = ready && checked.has(item.id);
              const inputId = `checklist-${item.id}`;
              return (
                <li key={item.id} className="flex gap-2.5">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={isChecked}
                    disabled={!ready}
                    onChange={() => onToggle(item.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-border text-accent focus:ring-accent/30"
                  />
                  <label htmlFor={inputId} className="min-w-0 cursor-pointer">
                    <span
                      className={
                        isChecked ? "text-muted line-through" : "font-medium"
                      }
                    >
                      {item.label}
                    </span>
                    {item.reason ? (
                      <span className="text-muted"> — {item.reason}</span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
