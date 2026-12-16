/**
 * Pure helpers for browser-local recent screening addresses.
 * No auth / server persistence — device-local only.
 */

import type { ScreeningOutcome } from "@/lib/types/report";

export const RECENT_LOOKUPS_STORAGE_KEY = "fpdd.recentScreeningLookups.v1";
export const RECENT_LOOKUPS_MAX = 8;

export type RecentLookup = {
  /** Display / re-query address (prefer geocoded match when available). */
  address: string;
  outcome: ScreeningOutcome;
  /** ISO timestamp when the lookup was recorded locally. */
  recordedAt: string;
};

export function normalizeRecentAddress(address: string): string {
  return address.trim().replace(/\s+/g, " ").toUpperCase();
}

export function parseRecentLookups(raw: string | null | undefined): RecentLookup[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: RecentLookup[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const address = typeof row.address === "string" ? row.address.trim() : "";
      const outcome = row.outcome;
      const recordedAt =
        typeof row.recordedAt === "string" ? row.recordedAt : "";
      if (
        !address ||
        !recordedAt ||
        (outcome !== "continue" &&
          outcome !== "hold" &&
          outcome !== "pass")
      ) {
        continue;
      }
      out.push({ address, outcome, recordedAt });
    }
    return out.slice(0, RECENT_LOOKUPS_MAX);
  } catch {
    return [];
  }
}

export function serializeRecentLookups(entries: RecentLookup[]): string {
  return JSON.stringify(entries.slice(0, RECENT_LOOKUPS_MAX));
}

/**
 * Prepend a lookup, dedupe by normalized address, cap list length.
 */
export function pushRecentLookup(
  existing: RecentLookup[],
  next: Omit<RecentLookup, "recordedAt"> & { recordedAt?: string },
): RecentLookup[] {
  const address = next.address.trim();
  if (!address) return existing.slice(0, RECENT_LOOKUPS_MAX);

  const key = normalizeRecentAddress(address);
  const recordedAt = next.recordedAt ?? new Date().toISOString();
  const filtered = existing.filter(
    (e) => normalizeRecentAddress(e.address) !== key,
  );
  return [{ address, outcome: next.outcome, recordedAt }, ...filtered].slice(
    0,
    RECENT_LOOKUPS_MAX,
  );
}
