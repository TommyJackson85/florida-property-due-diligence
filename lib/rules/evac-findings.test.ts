import { describe, expect, it } from "vitest";
import type { EvacuationResult } from "@/lib/evac";
import {
  buildEvacuationFinding,
  mergeEvacuationFinding,
  unknownEvacuationFinding,
} from "./evac-findings";
import { buildSkeletonFindings } from "./placeholders";

const baseResult = {
  source: "Florida Know Your Zone (FDEM)" as const,
  retrievedAt: "2026-12-17T12:00:00.000Z",
};

describe("buildEvacuationFinding", () => {
  it("maps an in-zone result to found + watch", () => {
    const result: EvacuationResult = {
      ...baseResult,
      zone: "B",
      county: "Miami-Dade",
      region: "Southeast",
      orderStatus: "None",
      inEvacuationZone: true,
    };
    const finding = buildEvacuationFinding(result);
    expect(finding.key).toBe("evacuation_zone");
    expect(finding.category).toBe("flood");
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("watch");
    expect(finding.value).toContain("Zone B");
    expect(finding.value).toContain("Miami-Dade");
    expect(finding.value).toMatch(/Know Your Zone orders/i);
    expect(finding.value?.toLowerCase()).not.toContain("travel plans");
    expect(finding.value?.toLowerCase()).not.toContain("before closing");
    expect(finding.sourceUrl).toContain("knowyourzone");
  });

  it("treats outside mapped zones as found info (not not_found)", () => {
    const result: EvacuationResult = {
      ...baseResult,
      zone: null,
      county: null,
      region: null,
      orderStatus: null,
      inEvacuationZone: false,
    };
    const finding = buildEvacuationFinding(result);
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("info");
    expect(finding.value?.toLowerCase()).toContain("not in a mapped");
  });
});

describe("unknownEvacuationFinding", () => {
  it("stays unknown and never invents a zone", () => {
    const finding = unknownEvacuationFinding(baseResult.retrievedAt);
    expect(finding.status).toBe("unknown");
    expect(finding.value).toMatch(/could not be confirmed/i);
  });
});

describe("mergeEvacuationFinding", () => {
  it("replaces the skeleton key and keeps order", () => {
    const base = buildSkeletonFindings(baseResult.retrievedAt);
    const next = buildEvacuationFinding({
      ...baseResult,
      zone: "A",
      county: "Pinellas",
      region: null,
      orderStatus: null,
      inEvacuationZone: true,
    });
    const merged = mergeEvacuationFinding(base, next);
    expect(merged.find((f) => f.key === "evacuation_zone")).toEqual(next);
    expect(merged.filter((f) => f.key === "evacuation_zone")).toHaveLength(1);
  });
});
