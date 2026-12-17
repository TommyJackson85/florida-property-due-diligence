import { describe, expect, it } from "vitest";
import { CHECKLIST_PROGRESS_STORAGE_KEY } from "./checklist-progress";
import { RECENT_LOOKUPS_STORAGE_KEY } from "./recent-lookups";
import { SAVED_SCREENINGS_STORAGE_KEY } from "./saved-screenings";
import { SCREENING_NOTES_STORAGE_KEY } from "./screening-notes";
import {
  clearDeviceData,
  DEVICE_DATA_STORAGE_KEYS,
  hasDeviceData,
  listDeviceDataLabels,
} from "./device-data";

function memoryStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map);
    },
  };
}

describe("device data helpers", () => {
  it("detects present buckets and ignores empty payloads", () => {
    const empty = memoryStorage({
      [RECENT_LOOKUPS_STORAGE_KEY]: "[]",
      [SCREENING_NOTES_STORAGE_KEY]: '{"byAddress":{}}',
    });
    expect(hasDeviceData(empty)).toBe(false);

    const full = memoryStorage({
      [SAVED_SCREENINGS_STORAGE_KEY]: JSON.stringify([
        {
          address: "40 Alton Road",
          label: "Murano",
          outcome: "hold",
          savedAt: "2026-12-17T12:00:00.000Z",
        },
      ]),
      [CHECKLIST_PROGRESS_STORAGE_KEY]: JSON.stringify({
        byAddress: { "40 ALTON ROAD": ["budget_dues"] },
      }),
    });
    expect(hasDeviceData(full)).toBe(true);
    expect(listDeviceDataLabels(full)).toEqual([
      "Saved screenings",
      "Checklist request marks",
    ]);
  });

  it("clears every known screening key", () => {
    const store = memoryStorage({
      [RECENT_LOOKUPS_STORAGE_KEY]: "[{}]",
      [SAVED_SCREENINGS_STORAGE_KEY]: "[{}]",
      [SCREENING_NOTES_STORAGE_KEY]: '{"byAddress":{"X":"note"}}',
      [CHECKLIST_PROGRESS_STORAGE_KEY]: '{"byAddress":{"X":["a"]}}',
      other: "keep",
    });
    expect(clearDeviceData(store)).toEqual([...DEVICE_DATA_STORAGE_KEYS]);
    expect(store.dump()).toEqual({ other: "keep" });
    expect(hasDeviceData(store)).toBe(false);
  });
});
