import { describe, expect, it } from "vitest";
import type { CompareRow, CompareSideSummary } from "./compare-summary";
import { compareCsvFilename, serializeCompareCsv } from "./compare-export";

function side(
  partial: Partial<CompareSideSummary> &
    Pick<CompareSideSummary, "address" | "reportId">,
): CompareSideSummary {
  return {
    rulesVersion: "1.0.0",
    contentHash: "abc",
    snapshotsLine: "none recorded",
    freshnessAlerts: [],
    complianceNotes: [],
    attributionNotices: [],
    geocodeMatch: {
      label: "matched (not a survey)",
      differs: false,
      lines: ["Address matched via Census (not a title survey)."],
    },
    outcome: "hold",
    outcomeLabel: "Hold",
    primaryReasons: [],
    attentionLabels: [],
    watchCount: 0,
    redFlagCount: 0,
    unknownCount: 0,
    notFoundCount: 0,
    lowConfidenceCount: 0,
    checklistCount: 0,
    findings: {},
    ...partial,
  };
}

describe("compare-export", () => {
  it("serializes audit comments and compare rows for Excel", () => {
    const left = side({
      address: "A St, Miami, FL",
      reportId: "scr_a",
      contentHash: "hash_a",
      lowConfidenceCount: 1,
      snapshotsLine: "DBPR condo 2026-12-01",
      freshnessAlerts: ["DBPR SIRS snapshot not loaded — refresh local extracts"],
      complianceNotes: [
        "Local DBPR / Sunbiz extracts: commercial redistribution not cleared — see data/NOTICE.md (not legal advice).",
      ],
      attentionLabels: ["SIRS filing", "Flood zone"],
    });
    const right = side({
      address: "B St, Miami, FL",
      reportId: "scr_b",
      outcome: "continue",
      outcomeLabel: "Continue",
      contentHash: "hash_b",
      complianceNotes: [
        "Report map uses Leaflet (BSD-2-Clause) only — react-leaflet (Hippocratic-2.1) is not a dependency.",
      ],
    });
    const rows: CompareRow[] = [
      {
        key: "outcome",
        label: "Outcome",
        left: "Hold",
        right: "Continue",
        differs: true,
      },
      {
        key: "flood_zone",
        label: "Flood zone",
        left: "AE · needs confirmation",
        right: "X",
        differs: true,
      },
    ];

    const csv = serializeCompareCsv(rows, left, right);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("# Report ID A: scr_a");
    expect(csv).toContain("# Report ID B: scr_b");
    expect(csv).toContain("# Content hash A: hash_a");
    expect(csv).toContain("# Needs confirmation A: 1");
    expect(csv).toContain("# Needs attention A: 2");
    expect(csv).toContain("# Snapshot alerts A: 1");
    expect(csv).toContain("# Geocode match A: matched (not a survey)");
    expect(csv).toContain("# Snapshots A: DBPR condo 2026-12-01");
    expect(csv).toContain("# Compliance A: Local DBPR / Sunbiz extracts");
    expect(csv).toContain("# Compliance B: Report map uses Leaflet");
    expect(csv).toContain("key,label,address_a,address_b,differs");
    expect(csv).toContain("outcome,Outcome,Hold,Continue,true");
    expect(csv).toContain("AE · needs confirmation");
    expect(csv).toContain("never count as safe");
  });

  it("builds a stable compare filename slug", () => {
    expect(
      compareCsvFilename("100 Main St, Miami, FL", "200 Oak Ave, Tampa, FL"),
    ).toBe("florida-compare-100-main-st-miami-fl-vs-200-oak-ave-tampa-fl.csv");
  });
});
