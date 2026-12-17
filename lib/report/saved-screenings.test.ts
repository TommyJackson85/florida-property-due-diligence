import { describe, expect, it } from "vitest";
import {
  findSavedScreening,
  parseSavedScreenings,
  refreshSavedOutcome,
  removeSavedScreening,
  renameSavedScreening,
  SAVED_SCREENINGS_MAX,
  saveScreening,
  serializeSavedScreenings,
} from "./saved-screenings";

const hold = {
  address: "40 Alton Road, Miami Beach, FL",
  label: "Murano",
  outcome: "hold" as const,
  savedAt: "2026-12-17T12:00:00.000Z",
};

describe("saved screenings helpers", () => {
  it("parses and serializes a round trip", () => {
    expect(parseSavedScreenings(serializeSavedScreenings([hold]))).toEqual([
      hold,
    ]);
  });

  it("rejects malformed payloads and duplicate addresses", () => {
    expect(parseSavedScreenings("nope")).toEqual([]);
    expect(
      parseSavedScreenings(
        JSON.stringify([
          hold,
          { ...hold, label: "again" },
          { address: "x" },
        ]),
      ),
    ).toEqual([hold]);
  });

  it("saves newest first, dedupes, and keeps an existing label", () => {
    const first = saveScreening([], {
      ...hold,
      savedAt: hold.savedAt,
    });
    const refreshed = saveScreening(first, {
      address: "40  alton road, miami beach, fl",
      outcome: "pass",
      savedAt: "2026-12-17T13:00:00.000Z",
    });
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0]?.outcome).toBe("pass");
    expect(refreshed[0]?.label).toBe("Murano");
    expect(refreshed[0]?.address).toBe("40  alton road, miami beach, fl");
  });

  it("renames and removes by normalized address", () => {
    const renamed = renameSavedScreening(
      [hold],
      "40 alton road, miami beach, fl",
      "  Murano Grande  ",
    );
    expect(renamed[0]?.label).toBe(" Murano Grande ");
    expect(
      parseSavedScreenings(serializeSavedScreenings(renamed))[0]?.label,
    ).toBe("Murano Grande");
    expect(
      findSavedScreening(
        removeSavedScreening(renamed, hold.address),
        hold.address,
      ),
    ).toBeNull();
  });

  it("refreshes outcome only when the address is already saved", () => {
    expect(
      refreshSavedOutcome([], {
        address: hold.address,
        outcome: "continue",
        savedAt: "2026-12-17T14:00:00.000Z",
      }),
    ).toEqual([]);

    const next = refreshSavedOutcome([hold], {
      address: hold.address,
      outcome: "continue",
      savedAt: "2026-12-17T14:00:00.000Z",
    });
    expect(next[0]?.outcome).toBe("continue");
    expect(next[0]?.label).toBe("Murano");
  });

  it("caps the list", () => {
    let entries = [] as ReturnType<typeof saveScreening>;
    for (let i = 0; i < SAVED_SCREENINGS_MAX + 3; i += 1) {
      entries = saveScreening(entries, {
        address: `${i} Main St, Miami, FL`,
        outcome: "hold",
        savedAt: `2026-12-17T12:${String(i).padStart(2, "0")}:00.000Z`,
      });
    }
    expect(entries).toHaveLength(SAVED_SCREENINGS_MAX);
    expect(entries[0]?.address.startsWith(`${SAVED_SCREENINGS_MAX + 2}`)).toBe(
      true,
    );
  });
});
