import { describe, expect, it } from "vitest";
import {
  noteForAddress,
  parseScreeningNotes,
  SCREENING_NOTES_MAX_LENGTH,
  serializeScreeningNotes,
  setScreeningNote,
} from "./screening-notes";

describe("screening notes helpers", () => {
  it("parses and serializes a round trip", () => {
    const store = {
      byAddress: {
        "40 ALTON ROAD, MIAMI BEACH, FL": "Seller promised reserve study.",
      },
    };
    expect(parseScreeningNotes(serializeScreeningNotes(store))).toEqual(store);
  });

  it("rejects malformed payloads", () => {
    expect(parseScreeningNotes("nope")).toEqual({ byAddress: {} });
    expect(parseScreeningNotes('{"byAddress":null}')).toEqual({
      byAddress: {},
    });
  });

  it("sets and clears notes by normalized address", () => {
    let store = setScreeningNote(
      { byAddress: {} },
      "  40 Alton Road, Miami Beach, FL ",
      "  Ask for estoppel  ",
    );
    expect(noteForAddress(store, "40 alton road, miami beach, fl")).toBe(
      "Ask for estoppel",
    );

    store = setScreeningNote(
      store,
      "40 Alton Road, Miami Beach, FL",
      "   ",
    );
    expect(noteForAddress(store, "40 Alton Road, Miami Beach, FL")).toBe("");
    expect(store.byAddress).toEqual({});
  });

  it("caps note length", () => {
    const long = "x".repeat(SCREENING_NOTES_MAX_LENGTH + 50);
    const store = setScreeningNote(
      { byAddress: {} },
      "100 SE 2nd St, Miami, FL",
      long,
    );
    expect(
      noteForAddress(store, "100 SE 2nd St, Miami, FL").length,
    ).toBe(SCREENING_NOTES_MAX_LENGTH);
  });
});
