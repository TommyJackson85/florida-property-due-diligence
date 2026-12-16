/**
 * Pure helpers for browser-local checklist request tracking.
 * Checking an item means “requested / noted on this device” — never clearance.
 */

import { normalizeRecentAddress } from "@/lib/report/recent-lookups";

export const CHECKLIST_PROGRESS_STORAGE_KEY = "fpdd.checklistProgress.v1";
/** Cap how many addresses keep progress on one device. */
export const CHECKLIST_PROGRESS_MAX_ADDRESSES = 20;

export type ChecklistProgressStore = {
  /** Normalized address → set of checked checklist item ids. */
  byAddress: Record<string, string[]>;
};

export function emptyChecklistProgress(): ChecklistProgressStore {
  return { byAddress: {} };
}

export function parseChecklistProgress(
  raw: string | null | undefined,
): ChecklistProgressStore {
  if (!raw) return emptyChecklistProgress();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return emptyChecklistProgress();
    }
    const byAddressRaw = (parsed as Record<string, unknown>).byAddress;
    if (!byAddressRaw || typeof byAddressRaw !== "object") {
      return emptyChecklistProgress();
    }
    const byAddress: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(
      byAddressRaw as Record<string, unknown>,
    )) {
      if (!key || !Array.isArray(value)) continue;
      const ids = [
        ...new Set(
          value.filter((id): id is string => typeof id === "string" && id.length > 0),
        ),
      ];
      if (ids.length > 0) byAddress[key] = ids;
    }
    return pruneChecklistProgress({ byAddress });
  } catch {
    return emptyChecklistProgress();
  }
}

export function serializeChecklistProgress(
  store: ChecklistProgressStore,
): string {
  return JSON.stringify(pruneChecklistProgress(store));
}

/**
 * Drop empty address buckets and cap address count (newest keys kept when
 * over cap — callers should re-touch on write via toggle).
 */
export function pruneChecklistProgress(
  store: ChecklistProgressStore,
): ChecklistProgressStore {
  const entries = Object.entries(store.byAddress).filter(
    ([, ids]) => ids.length > 0,
  );
  if (entries.length <= CHECKLIST_PROGRESS_MAX_ADDRESSES) {
    return { byAddress: Object.fromEntries(entries) };
  }
  return {
    byAddress: Object.fromEntries(
      entries.slice(-CHECKLIST_PROGRESS_MAX_ADDRESSES),
    ),
  };
}

export function checkedIdsForAddress(
  store: ChecklistProgressStore,
  address: string,
): Set<string> {
  const key = normalizeRecentAddress(address);
  if (!key) return new Set();
  return new Set(store.byAddress[key] ?? []);
}

/**
 * Toggle a checklist item id for an address. Returns a new store.
 */
export function toggleChecklistItem(
  store: ChecklistProgressStore,
  address: string,
  itemId: string,
): ChecklistProgressStore {
  const key = normalizeRecentAddress(address);
  const id = itemId.trim();
  if (!key || !id) return store;

  const current = new Set(store.byAddress[key] ?? []);
  if (current.has(id)) current.delete(id);
  else current.add(id);

  const byAddress = { ...store.byAddress };
  if (current.size === 0) {
    delete byAddress[key];
  } else {
    // Re-insert so prune keeps recently touched addresses when capping.
    delete byAddress[key];
    byAddress[key] = [...current].sort();
  }
  return pruneChecklistProgress({ byAddress });
}

export function clearChecklistProgressForAddress(
  store: ChecklistProgressStore,
  address: string,
): ChecklistProgressStore {
  const key = normalizeRecentAddress(address);
  if (!key || !(key in store.byAddress)) return store;
  const byAddress = { ...store.byAddress };
  delete byAddress[key];
  return { byAddress };
}
