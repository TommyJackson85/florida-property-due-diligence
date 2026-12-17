/**
 * Pure helpers for browser-local saved (pinned) screenings.
 * Independent of the capped recent-lookups list. No auth / server persistence.
 */

import {
  normalizeRecentAddress,
} from "@/lib/report/recent-lookups";
import type { ScreeningOutcome } from "@/lib/types/report";

export const SAVED_SCREENINGS_STORAGE_KEY = "fpdd.savedScreenings.v1";
export const SAVED_SCREENINGS_MAX = 20;
export const SAVED_SCREENING_LABEL_MAX = 80;

export type SavedScreening = {
  /** Display / re-query address. */
  address: string;
  /** Optional short name. Empty means show the address. */
  label: string;
  outcome: ScreeningOutcome;
  /** ISO timestamp when the pin was last saved or refreshed. */
  savedAt: string;
};

function isOutcome(value: unknown): value is ScreeningOutcome {
  return value === "continue" || value === "hold" || value === "pass";
}

/** Keep a trailing space so a name can still be typed. */
function clampLabel(label: string): string {
  return label.replace(/\s+/g, " ").slice(0, SAVED_SCREENING_LABEL_MAX);
}

function cleanLabel(label: string): string {
  return clampLabel(label).trim();
}

export function parseSavedScreenings(
  raw: string | null | undefined,
): SavedScreening[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SavedScreening[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const address = typeof row.address === "string" ? row.address.trim() : "";
      const savedAt = typeof row.savedAt === "string" ? row.savedAt : "";
      const label =
        typeof row.label === "string" ? cleanLabel(row.label) : "";
      if (!address || !savedAt || !isOutcome(row.outcome)) continue;
      const key = normalizeRecentAddress(address);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ address, label, outcome: row.outcome, savedAt });
    }
    return out.slice(0, SAVED_SCREENINGS_MAX);
  } catch {
    return [];
  }
}

export function serializeSavedScreenings(entries: SavedScreening[]): string {
  return JSON.stringify(
    entries.slice(0, SAVED_SCREENINGS_MAX).map((entry) => ({
      ...entry,
      label: cleanLabel(entry.label),
    })),
  );
}

export function findSavedScreening(
  entries: SavedScreening[],
  address: string,
): SavedScreening | null {
  const key = normalizeRecentAddress(address);
  if (!key) return null;
  return (
    entries.find((entry) => normalizeRecentAddress(entry.address) === key) ??
    null
  );
}

/**
 * Pin or refresh a screening. Same address keeps an existing label unless
 * `label` is provided. Newest pin moves to the front.
 */
export function saveScreening(
  existing: SavedScreening[],
  next: {
    address: string;
    outcome: ScreeningOutcome;
    label?: string;
    savedAt?: string;
  },
): SavedScreening[] {
  const address = next.address.trim();
  const key = normalizeRecentAddress(address);
  if (!key) return existing.slice(0, SAVED_SCREENINGS_MAX);

  const prior = findSavedScreening(existing, address);
  const label =
    next.label === undefined
      ? (prior?.label ?? "")
      : cleanLabel(next.label);
  const saved: SavedScreening = {
    address,
    label,
    outcome: next.outcome,
    savedAt: next.savedAt ?? new Date().toISOString(),
  };
  const rest = existing.filter(
    (entry) => normalizeRecentAddress(entry.address) !== key,
  );
  return [saved, ...rest].slice(0, SAVED_SCREENINGS_MAX);
}

export function renameSavedScreening(
  existing: SavedScreening[],
  address: string,
  label: string,
): SavedScreening[] {
  const key = normalizeRecentAddress(address);
  if (!key) return existing;
  const cleaned = clampLabel(label);
  return existing.map((entry) =>
    normalizeRecentAddress(entry.address) === key
      ? { ...entry, label: cleaned }
      : entry,
  );
}

export function removeSavedScreening(
  existing: SavedScreening[],
  address: string,
): SavedScreening[] {
  const key = normalizeRecentAddress(address);
  if (!key) return existing;
  return existing.filter(
    (entry) => normalizeRecentAddress(entry.address) !== key,
  );
}

/**
 * When a saved address is screened again, refresh outcome and timestamp
 * without changing the name the user chose.
 */
export function refreshSavedOutcome(
  existing: SavedScreening[],
  next: { address: string; outcome: ScreeningOutcome; savedAt?: string },
): SavedScreening[] {
  if (!findSavedScreening(existing, next.address)) return existing;
  return saveScreening(existing, {
    address: next.address.trim(),
    outcome: next.outcome,
    savedAt: next.savedAt,
  });
}
