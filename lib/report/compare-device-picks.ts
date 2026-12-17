/**
 * Pure helpers for compare-page address suggestions from device-local
 * saved screenings and recent lookups. No network.
 */

import {
  normalizeRecentAddress,
  type RecentLookup,
} from "@/lib/report/recent-lookups";
import type { SavedScreening } from "@/lib/report/saved-screenings";
import type { ScreeningOutcome } from "@/lib/types/report";

export type CompareDevicePickSource = "saved" | "recent";

export type CompareDevicePick = {
  address: string;
  /** Optional short name (saved pins only). */
  label: string;
  outcome: ScreeningOutcome;
  source: CompareDevicePickSource;
};

export const COMPARE_DEVICE_PICKS_MAX = 12;

/**
 * Prefer saved pins (with labels), then recent lookups not already covered.
 * Dedupes by normalized address. Cap list length for the compare UI.
 */
export function buildCompareDevicePicks(input: {
  saved?: SavedScreening[];
  recent?: RecentLookup[];
  max?: number;
}): CompareDevicePick[] {
  const max = input.max ?? COMPARE_DEVICE_PICKS_MAX;
  const out: CompareDevicePick[] = [];
  const seen = new Set<string>();

  for (const entry of input.saved ?? []) {
    const address = entry.address.trim();
    const key = normalizeRecentAddress(address);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      address,
      label: entry.label.trim(),
      outcome: entry.outcome,
      source: "saved",
    });
    if (out.length >= max) return out;
  }

  for (const entry of input.recent ?? []) {
    const address = entry.address.trim();
    const key = normalizeRecentAddress(address);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      address,
      label: "",
      outcome: entry.outcome,
      source: "recent",
    });
    if (out.length >= max) return out;
  }

  return out;
}

/** Display title for a pick: label when present, else the address. */
export function compareDevicePickTitle(pick: CompareDevicePick): string {
  return pick.label || pick.address;
}
