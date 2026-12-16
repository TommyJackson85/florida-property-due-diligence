import { describe, expect, it } from "vitest";
import {
  normalizeRecentAddress,
  parseRecentLookups,
  pushRecentLookup,
  serializeRecentLookups,
} from "./recent-lookups";

describe("recent lookups helpers", () => {
  it("normalizes addresses for dedupe", () => {
    expect(normalizeRecentAddress("  40 Alton  Road ")).toBe("40 ALTON ROAD");
  });

  it("parses and serializes a round trip", () => {
    const entries = [
      {
        address: "40 Alton Road, Miami Beach, FL",
        outcome: "hold" as const,
        recordedAt: "2026-12-16T20:00:00.000Z",
      },
    ];
    const raw = serializeRecentLookups(entries);
    expect(parseRecentLookups(raw)).toEqual(entries);
  });

  it("rejects malformed storage payloads", () => {
    expect(parseRecentLookups("not-json")).toEqual([]);
    expect(parseRecentLookups('[{"address":"x"}]')).toEqual([]);
  });

  it("pushes newest first and dedupes by address", () => {
    const first = pushRecentLookup([], {
      address: "40 Alton Road, Miami Beach, FL",
      outcome: "hold",
      recordedAt: "2026-12-16T20:00:00.000Z",
    });
    const second = pushRecentLookup(first, {
      address: "40  alton road, miami beach, fl",
      outcome: "pass",
      recordedAt: "2026-12-16T21:00:00.000Z",
    });
    expect(second).toHaveLength(1);
    expect(second[0]?.outcome).toBe("pass");
    expect(second[0]?.recordedAt).toBe("2026-12-16T21:00:00.000Z");
  });
});
