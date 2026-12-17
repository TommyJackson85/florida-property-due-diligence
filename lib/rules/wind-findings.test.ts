import { describe, expect, it } from "vitest";
import type { WindResult } from "@/lib/wind";
import {
  buildWindFinding,
  mergeWindFinding,
  unknownWindFinding,
  WIND_SOURCE_URL,
} from "./wind-findings";
import { buildSkeletonFindings } from "./placeholders";

const retrievedAt = "2026-12-17T12:00:00.000Z";

describe("buildWindFinding", () => {
  it("flags HVHZ as watch with statutory speed", () => {
    const result: WindResult = {
      county: "Miami-Dade",
      riskCategoryIIWindMph: 175,
      inHighVelocityHurricaneZone: true,
      inWindBorneDebrisRegion: true,
      method: "fbc-hvhz",
      source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
      retrievedAt,
    };
    const finding = buildWindFinding(result);
    expect(finding.key).toBe("wind_design");
    expect(finding.category).toBe("structure");
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("watch");
    expect(finding.value).toContain("175 mph");
    expect(finding.value).toContain("High-Velocity Hurricane Zone");
    expect(finding.sourceUrl).toBe(WIND_SOURCE_URL);
    expect(WIND_SOURCE_URL).toContain("windzones_cat2_asce7_22");
  });

  it("uses info when outside HVHZ and below debris threshold", () => {
    const result: WindResult = {
      county: "Leon",
      riskCategoryIIWindMph: 120,
      inHighVelocityHurricaneZone: false,
      inWindBorneDebrisRegion: false,
      method: "asce7-22-cat2-nearest-contour",
      source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
      retrievedAt,
    };
    const finding = buildWindFinding(result);
    expect(finding.severity).toBe("info");
    expect(finding.value).toContain("120 mph");
    expect(finding.value).toContain("outside HVHZ");
  });
});

describe("unknownWindFinding", () => {
  it("stays unknown on soft failure", () => {
    const finding = unknownWindFinding(retrievedAt);
    expect(finding.status).toBe("unknown");
    expect(finding.severity).toBe("info");
  });
});

describe("mergeWindFinding", () => {
  it("replaces the skeleton wind_design key", () => {
    const base = buildSkeletonFindings(retrievedAt);
    const next = buildWindFinding({
      county: "Broward",
      riskCategoryIIWindMph: 170,
      inHighVelocityHurricaneZone: true,
      inWindBorneDebrisRegion: true,
      method: "fbc-hvhz",
      source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
      retrievedAt,
    });
    const merged = mergeWindFinding(base, next);
    expect(merged.find((f) => f.key === "wind_design")).toEqual(next);
  });
});
