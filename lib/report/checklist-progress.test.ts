import { describe, expect, it } from "vitest";
import {
  checkedIdsForAddress,
  clearChecklistProgressForAddress,
  parseChecklistProgress,
  serializeChecklistProgress,
  toggleChecklistItem,
} from "./checklist-progress";

describe("checklist progress helpers", () => {
  it("parses and serializes a round trip", () => {
    const store = {
      byAddress: {
        "40 ALTON ROAD, MIAMI BEACH, FL": ["estoppel", "flood_docs"],
      },
    };
    const raw = serializeChecklistProgress(store);
    expect(parseChecklistProgress(raw)).toEqual(store);
  });

  it("rejects malformed storage payloads", () => {
    expect(parseChecklistProgress("not-json")).toEqual({ byAddress: {} });
    expect(parseChecklistProgress('{"byAddress":"x"}')).toEqual({
      byAddress: {},
    });
  });

  it("toggles items and normalizes address keys", () => {
    let store = toggleChecklistItem(
      { byAddress: {} },
      "  40 Alton Road, Miami Beach, FL ",
      "estoppel",
    );
    expect(
      checkedIdsForAddress(store, "40 alton road, miami beach, fl").has(
        "estoppel",
      ),
    ).toBe(true);

    store = toggleChecklistItem(
      store,
      "40 Alton Road, Miami Beach, FL",
      "estoppel",
    );
    expect(
      checkedIdsForAddress(store, "40 Alton Road, Miami Beach, FL").size,
    ).toBe(0);
  });

  it("clears progress for one address", () => {
    const store = clearChecklistProgressForAddress(
      {
        byAddress: {
          "40 ALTON ROAD, MIAMI BEACH, FL": ["estoppel"],
          "100 SE 2ND ST, MIAMI, FL": ["flood_docs"],
        },
      },
      "40 Alton Road, Miami Beach, FL",
    );
    expect(store.byAddress).toEqual({
      "100 SE 2ND ST, MIAMI, FL": ["flood_docs"],
    });
  });
});
