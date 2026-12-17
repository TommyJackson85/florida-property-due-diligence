import { describe, expect, it } from "vitest";
import { buildSkeletonReport, FIXTURE_RETRIEVED_AT } from "./fixture";
import { PRIMARY_FINDING_CATEGORIES } from "@/lib/types/report";

describe("buildSkeletonReport", () => {
  it("defaults outcome to hold when all findings are unknown", () => {
    const report = buildSkeletonReport();

    expect(report.outcome).toBe("hold");
    expect(report.outcomeReasons.length).toBeGreaterThan(0);
    expect(report.findings.every((f) => f.status === "unknown")).toBe(true);
    expect(report.checklist).toEqual([]);
    expect(report.reportId).toMatch(/^scr_/);
    expect(report.audit.contentHash).toHaveLength(64);
    expect(report.whyOutcome.length).toBeGreaterThan(0);
  });

  it("includes address and provenance on every finding", () => {
    const report = buildSkeletonReport("100 SE 2nd St, Miami, FL");

    expect(report.address).toContain("Miami");
    for (const finding of report.findings) {
      expect(finding.source).toBeTruthy();
      expect(typeof finding.sourceUrl).toBe("string");
      expect(finding.retrievedAt).toBe(FIXTURE_RETRIEVED_AT);
    }
  });

  it("has findings in every primary category used by the report UI", () => {
    const report = buildSkeletonReport();
    const categories = new Set(report.findings.map((f) => f.category));

    for (const category of PRIMARY_FINDING_CATEGORIES) {
      expect(categories.has(category)).toBe(true);
    }
  });

  it("never labels unknown findings as OK or safe", () => {
    const report = buildSkeletonReport();
    for (const finding of report.findings) {
      const blob = `${finding.label} ${finding.value ?? ""} ${finding.status}`;
      expect(blob.toLowerCase()).not.toMatch(/\b(non-compliant)\b/);
      if (finding.status === "unknown") {
        expect(blob.toLowerCase()).not.toMatch(/\b(you should|waive|accept)\b/);
      }
    }
  });

  it("leaves map location and overlay geometries null on the skeleton", () => {
    const report = buildSkeletonReport();
    expect(report.location).toBeNull();
    expect(report.floodZoneGeometry).toBeNull();
    expect(report.parcelGeometry).toBeNull();
    expect(report.evacZoneGeometry).toBeNull();
    expect(report.wetlandGeometry).toBeNull();
  });
});
