/**
 * Pure helpers for browser-local screening notes per address.
 * Notes are personal working text — never findings or clearance.
 */

import { normalizeRecentAddress } from "@/lib/report/recent-lookups";

export const SCREENING_NOTES_STORAGE_KEY = "fpdd.screeningNotes.v1";
export const SCREENING_NOTES_MAX_ADDRESSES = 20;
export const SCREENING_NOTES_MAX_LENGTH = 2000;

export type ScreeningNotesStore = {
  /** Normalized address → note text. */
  byAddress: Record<string, string>;
};

export function emptyScreeningNotes(): ScreeningNotesStore {
  return { byAddress: {} };
}

export function parseScreeningNotes(
  raw: string | null | undefined,
): ScreeningNotesStore {
  if (!raw) return emptyScreeningNotes();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return emptyScreeningNotes();
    }
    const byAddressRaw = (parsed as Record<string, unknown>).byAddress;
    if (!byAddressRaw || typeof byAddressRaw !== "object") {
      return emptyScreeningNotes();
    }
    const byAddress: Record<string, string> = {};
    for (const [key, value] of Object.entries(
      byAddressRaw as Record<string, unknown>,
    )) {
      if (!key || typeof value !== "string") continue;
      const text = value.trim().slice(0, SCREENING_NOTES_MAX_LENGTH);
      if (text) byAddress[key] = text;
    }
    return pruneScreeningNotes({ byAddress });
  } catch {
    return emptyScreeningNotes();
  }
}

export function serializeScreeningNotes(store: ScreeningNotesStore): string {
  return JSON.stringify(pruneScreeningNotes(store));
}

export function pruneScreeningNotes(
  store: ScreeningNotesStore,
): ScreeningNotesStore {
  const entries = Object.entries(store.byAddress).filter(
    ([, text]) => text.trim().length > 0,
  );
  if (entries.length <= SCREENING_NOTES_MAX_ADDRESSES) {
    return { byAddress: Object.fromEntries(entries) };
  }
  return {
    byAddress: Object.fromEntries(
      entries.slice(-SCREENING_NOTES_MAX_ADDRESSES),
    ),
  };
}

export function noteForAddress(
  store: ScreeningNotesStore,
  address: string,
): string {
  const key = normalizeRecentAddress(address);
  if (!key) return "";
  return store.byAddress[key] ?? "";
}

/**
 * Upsert or clear a note for an address. Empty text removes the bucket.
 */
export function setScreeningNote(
  store: ScreeningNotesStore,
  address: string,
  text: string,
): ScreeningNotesStore {
  const key = normalizeRecentAddress(address);
  if (!key) return store;

  const trimmed = text.trim().slice(0, SCREENING_NOTES_MAX_LENGTH);
  const byAddress = { ...store.byAddress };
  delete byAddress[key];
  if (trimmed) {
    byAddress[key] = trimmed;
  }
  return pruneScreeningNotes({ byAddress });
}
