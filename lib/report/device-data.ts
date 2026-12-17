/**
 * Pure helpers for clearing browser-local screening data on this device.
 * Covers recent lookups, saved pins, notes, and checklist request marks.
 * Not an account wipe — there is no server history yet.
 */

import { CHECKLIST_PROGRESS_STORAGE_KEY } from "@/lib/report/checklist-progress";
import { RECENT_LOOKUPS_STORAGE_KEY } from "@/lib/report/recent-lookups";
import { SAVED_SCREENINGS_STORAGE_KEY } from "@/lib/report/saved-screenings";
import { SCREENING_NOTES_STORAGE_KEY } from "@/lib/report/screening-notes";

export const DEVICE_DATA_STORAGE_KEYS = [
  RECENT_LOOKUPS_STORAGE_KEY,
  SAVED_SCREENINGS_STORAGE_KEY,
  SCREENING_NOTES_STORAGE_KEY,
  CHECKLIST_PROGRESS_STORAGE_KEY,
] as const;

export type DeviceDataStorageKey = (typeof DEVICE_DATA_STORAGE_KEYS)[number];

export type DeviceDataBucket = {
  key: DeviceDataStorageKey;
  label: string;
};

export const DEVICE_DATA_BUCKETS: readonly DeviceDataBucket[] = [
  { key: RECENT_LOOKUPS_STORAGE_KEY, label: "Recent lookups" },
  { key: SAVED_SCREENINGS_STORAGE_KEY, label: "Saved screenings" },
  { key: SCREENING_NOTES_STORAGE_KEY, label: "Screening notes" },
  { key: CHECKLIST_PROGRESS_STORAGE_KEY, label: "Checklist request marks" },
] as const;

type StorageLike = {
  getItem(key: string): string | null;
  removeItem(key: string): void;
};

function isPresent(raw: string | null): boolean {
  if (raw == null) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed === "[]" || trimmed === "{}") return false;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) return parsed.length > 0;
    if (parsed && typeof parsed === "object") {
      const byAddress = (parsed as { byAddress?: unknown }).byAddress;
      if (byAddress && typeof byAddress === "object") {
        return Object.keys(byAddress as object).length > 0;
      }
      return Object.keys(parsed as object).length > 0;
    }
  } catch {
    return true;
  }
  return true;
}

/** True when any known device-local screening bucket has content. */
export function hasDeviceData(storage: StorageLike): boolean {
  return DEVICE_DATA_BUCKETS.some((bucket) =>
    isPresent(storage.getItem(bucket.key)),
  );
}

/** Labels for buckets that currently hold data. */
export function listDeviceDataLabels(storage: StorageLike): string[] {
  return DEVICE_DATA_BUCKETS.filter((bucket) =>
    isPresent(storage.getItem(bucket.key)),
  ).map((bucket) => bucket.label);
}

/**
 * Remove every known screening localStorage key.
 * Returns the keys that were cleared (always the full set).
 */
export function clearDeviceData(storage: StorageLike): DeviceDataStorageKey[] {
  const cleared: DeviceDataStorageKey[] = [];
  for (const key of DEVICE_DATA_STORAGE_KEYS) {
    storage.removeItem(key);
    cleared.push(key);
  }
  return cleared;
}
