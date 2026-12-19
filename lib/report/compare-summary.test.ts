import { describe, expect, it } from "vitest";
import type { Finding, Report } from "@/lib/types/report";
import {
  buildCompareRows,
  buildCompareSideSummary,
  compareRulesVersionMismatchNote,
  countCompareDiffers,
  filterCompareRows,
  shortenContentHash,
} from "./compare-summary";

function finding(
  partial: Partial<Finding> & Pick<Finding, "key" | "label" | "category">,
): Finding {
  return {
    status: "unknown",
    value: null,
    severity: "info",
    source: "test",
    sourceUrl: "https://example.com",
    retrievedAt: "2026-12-16T00:00:00.000Z",
    ...partial,
  };
}

function report(overrides: Partial<Report> & { address: string }): Report {
  return {
    findings: [],
    outcome: "hold",
    outcomeReasons: ["Needs document review: missing flood confirmation"],
    whyOutcome: [
      {
        ruleId: "hold_flood_unconfirmed",
        detail: "missing flood confirmation",
      },
    ],
    reportId: "scr_test_compare",
    audit: {
      rulesVersion: "1.0.0",
      snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
      contentHash: "0".repeat(64),
      generatedAt: "2026-12-16T00:00:00.000Z",
    },
    checklist: [{ id: "estoppel", label: "Estoppel" }],
    ...overrides,
  };
}

describe("compare-summary", () => {
  it("builds side summaries and marks differing rows", () => {
    const left = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        outcome: "hold",
        findings: [
          finding({
            key: "flood_zone",
            label: "Flood zone",
            category: "flood",
            status: "found",
            value: "AE",
            severity: "watch",
          }),
        ],
      }),
    );
    const right = buildCompareSideSummary(
      report({
        address: "B St, Miami, FL",
        outcome: "pass",
        outcomeReasons: ["Pass: inactive association"],
        findings: [
          finding({
            key: "flood_zone",
            label: "Flood zone",
            category: "flood",
            status: "found",
            value: "X",
            severity: "info",
          }),
        ],
        checklist: [
          { id: "estoppel", label: "Estoppel" },
          { id: "flood_docs", label: "Flood docs" },
        ],
      }),
    );

    expect(left.outcomeLabel).toBe("Needs document review");
    expect(right.outcomeLabel).toBe("Material blockers on this screen");
    expect(left.reportId).toBe("scr_test_compare");
    expect(left.rulesVersion).toBe("1.0.0");
    expect(left.contentHash).toBe("0".repeat(64));
    expect(left.snapshotsLine).toBe("none recorded");
    expect(left.freshnessAlerts.length).toBe(3);
    expect(left.freshnessAlerts[0]).toContain("not loaded");
    expect(left.geocodeMatch.label).toBe("unknown (no geocode)");
    expect(left.lowConfidenceCount).toBe(0);
    expect(left.attentionLabels).toEqual(["Flood zone"]);

    const rows = buildCompareRows(left, right);
    const outcome = rows.find((r) => r.key === "outcome");
    const reportId = rows.find((r) => r.key === "report_id");
    const rulesVersion = rows.find((r) => r.key === "rules_version");
    const contentHash = rows.find((r) => r.key === "content_hash");
    const snapshots = rows.find((r) => r.key === "snapshots");
    const needsConfirm = rows.find((r) => r.key === "needs_confirmation");
    const needsAttention = rows.find((r) => r.key === "needs_attention");
    const snapshotAlerts = rows.find((r) => r.key === "snapshot_alerts");
    const geocode = rows.find((r) => r.key === "geocode_match");
    const flood = rows.find((r) => r.key === "flood_zone");
    const checklist = rows.find((r) => r.key === "checklist");

    expect(outcome?.differs).toBe(true);
    expect(reportId?.left).toBe("scr_test_compare");
    expect(rulesVersion?.left).toBe("1.0.0");
    expect(rulesVersion?.differs).toBe(false);
    expect(contentHash?.left).toBe(shortenContentHash("0".repeat(64)));
    expect(contentHash?.differs).toBe(false);
    expect(snapshots?.left).toBe("none recorded");
    expect(snapshots?.right).toBe("none recorded");
    expect(snapshots?.differs).toBe(false);
    expect(needsConfirm?.left).toBe("0");
    expect(needsAttention?.left).toBe("1");
    expect(needsAttention?.right).toBe("0");
    expect(needsAttention?.differs).toBe(true);
    expect(snapshotAlerts?.left).toBe("3");
    expect(geocode?.left).toBe("unknown (no geocode)");
    expect(flood?.left).toBe("AE");
    expect(flood?.right).toBe("X");
    expect(flood?.differs).toBe(true);
    expect(checklist?.left).toBe("1");
    expect(checklist?.right).toBe("2");
    expect(compareRulesVersionMismatchNote(left, right)).toBeNull();
  });

  it("shortens content hashes for compare display", () => {
    expect(shortenContentHash("abcdef0123456789")).toBe("abcdef01…");
    expect(shortenContentHash("abc")).toBe("abc");
    expect(shortenContentHash("")).toBe("(none)");
  });

  it("marks content hash rows when hashes differ", () => {
    const left = buildCompareSideSummary(
      report({ address: "A St, Miami, FL" }),
    );
    const right = buildCompareSideSummary(
      report({
        address: "B St, Miami, FL",
        audit: {
          rulesVersion: "1.0.0",
          snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
          contentHash: "f".repeat(64),
          generatedAt: "2026-12-16T00:00:00.000Z",
        },
      }),
    );
    const row = buildCompareRows(left, right).find(
      (r) => r.key === "content_hash",
    );
    expect(row?.differs).toBe(true);
    expect(row?.right).toBe(shortenContentHash("f".repeat(64)));
  });

  it("filters compare rows to differs-only when requested", () => {
    const left = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        findings: [
          finding({
            key: "flood_zone",
            label: "Flood zone",
            category: "flood",
            status: "found",
            value: "AE",
            severity: "watch",
          }),
        ],
      }),
    );
    const right = buildCompareSideSummary(
      report({
        address: "B St, Miami, FL",
        outcome: "pass",
        findings: [
          finding({
            key: "flood_zone",
            label: "Flood zone",
            category: "flood",
            status: "found",
            value: "X",
            severity: "info",
          }),
        ],
      }),
    );
    const rows = buildCompareRows(left, right);
    const differs = filterCompareRows(rows, { differsOnly: true });
    expect(differs.every((r) => r.differs)).toBe(true);
    expect(countCompareDiffers(rows)).toBe(differs.length);
    expect(filterCompareRows(rows, { differsOnly: false })).toHaveLength(
      rows.length,
    );
  });

  it("warns when compare sides use different rules versions", () => {
    const left = buildCompareSideSummary(
      report({ address: "A St, Miami, FL" }),
    );
    const right = buildCompareSideSummary(
      report({
        address: "B St, Miami, FL",
        audit: {
          rulesVersion: "1.1.0",
          snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
          contentHash: "1".repeat(64),
          generatedAt: "2026-12-16T00:00:00.000Z",
        },
      }),
    );
    const row = buildCompareRows(left, right).find(
      (r) => r.key === "rules_version",
    );
    expect(row?.differs).toBe(true);
    expect(compareRulesVersionMismatchNote(left, right)).toContain(
      "Rules versions differ",
    );
  });

  it("includes low-confidence findings in compare attention labels", () => {
    const side = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        findings: [
          finding({
            key: "sirs_filing",
            label: "SIRS filing",
            category: "reserves",
            status: "unknown",
            value: "Ambiguous name match",
            matchConfidence: "low",
          }),
        ],
      }),
    );
    expect(side.attentionLabels).toContain("SIRS filing");
    expect(side.lowConfidenceCount).toBe(1);
  });

  it("passes audit compliance notes through to compare sides", () => {
    const note =
      "Local DBPR / Sunbiz extracts: commercial redistribution not cleared — see data/NOTICE.md (not legal advice).";
    const side = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        audit: {
          rulesVersion: "1.0.0",
          snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
          contentHash: "0".repeat(64),
          generatedAt: "2026-12-16T00:00:00.000Z",
          complianceNotes: [note],
        },
      }),
    );
    expect(side.complianceNotes).toEqual([note]);
  });

  it("marks Snapshots metric when as-of lines differ", () => {
    const left = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        audit: {
          rulesVersion: "1.0.0",
          snapshots: {
            dbprCondo: "2026-12-01T00:00:00.000Z",
            dbprSirs: null,
            sunbiz: null,
          },
          contentHash: "0".repeat(64),
          generatedAt: "2026-12-16T00:00:00.000Z",
        },
      }),
    );
    const right = buildCompareSideSummary(
      report({
        address: "B St, Miami, FL",
        audit: {
          rulesVersion: "1.0.0",
          snapshots: {
            dbprCondo: "2026-11-01T00:00:00.000Z",
            dbprSirs: null,
            sunbiz: null,
          },
          contentHash: "1".repeat(64),
          generatedAt: "2026-12-16T00:00:00.000Z",
        },
      }),
    );
    const row = buildCompareRows(left, right).find((r) => r.key === "snapshots");
    expect(row?.left).toContain("DBPR condo 2026-12-01");
    expect(row?.right).toContain("DBPR condo 2026-11-01");
    expect(row?.differs).toBe(true);
  });

  it("flags geocode query vs match differences on compare sides", () => {
    const side = buildCompareSideSummary(
      report({
        address: "100 Main St, Miami, FL",
        geocode: {
          queryAddress: "100 Main Street Miami FL",
          matchedAddress: "100 MAIN ST, MIAMI, FL, 33130",
          source: "US Census Bureau Geocoder",
          sourceUrl: "https://geocoding.geo.census.gov/geocoder/",
        },
      }),
    );
    expect(side.geocodeMatch.differs).toBe(true);
    expect(side.geocodeMatch.label).toBe("needs confirmation");
    expect(side.geocodeMatch.lines[0]).toContain("You entered:");
  });

  it("surfaces stale snapshot freshness on compare sides", () => {
    const now = new Date("2026-12-17T00:00:00.000Z");
    const side = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        audit: {
          rulesVersion: "1.0.0",
          snapshots: {
            dbprCondo: "2026-01-01",
            dbprSirs: "2026-12-10",
            sunbiz: "2026-11-01",
          },
          contentHash: "0".repeat(64),
          generatedAt: "2026-12-16T00:00:00.000Z",
        },
      }),
      now,
    );
    expect(side.freshnessAlerts.some((a) => a.includes("DBPR condo"))).toBe(
      true,
    );
    expect(side.freshnessAlerts.some((a) => a.includes("stale"))).toBe(true);
  });

  it("surfaces low-confidence needs confirmation on finding cells", () => {
    const side = buildCompareSideSummary(
      report({
        address: "A St, Miami, FL",
        findings: [
          finding({
            key: "sirs_filing",
            label: "SIRS filing",
            category: "reserves",
            status: "unknown",
            value: "Ambiguous name match",
            matchConfidence: "low",
          }),
        ],
      }),
    );
    expect(side.lowConfidenceCount).toBe(1);
    expect(side.findings.sirs_filing?.display).toContain("needs confirmation");
  });
});
