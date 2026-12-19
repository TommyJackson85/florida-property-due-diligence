import { describe, expect, it } from "vitest";
import type { Finding, Report } from "@/lib/types/report";
import {
  buildReportCsvMeta,
  buildReportTableRows,
  escapeCsvCell,
  reportCsvFilename,
  serializeReportCsv,
} from "./table-export";

function finding(
  partial: Partial<Finding> & Pick<Finding, "key" | "label" | "category">,
): Finding {
  return {
    status: "unknown",
    value: null,
    severity: "info",
    source: "test",
    sourceUrl: "https://example.com",
    retrievedAt: "2026-12-17T00:00:00.000Z",
    ...partial,
  };
}

const sampleReport: Report = {
  address: "40 Alton Road, Miami Beach, FL",
  outcome: "hold",
  outcomeReasons: ['Needs document review: flood zone is "AE"'],
  whyOutcome: [
    {
      ruleId: "hold_flood_severity",
      findingKey: "flood_zone",
      findingLabel: "Flood zone",
      detail: 'flood zone is "AE"',
    },
  ],
  reportId: "scr_test_table",
  audit: {
    rulesVersion: "1.1.0",
    snapshots: {
      dbprCondo: "2026-12-14T00:00:00.000Z",
      dbprSirs: null,
      sunbiz: "2026-10-06",
    },
    contentHash: "0".repeat(64),
    generatedAt: "2026-12-17T00:00:00.000Z",
    complianceNotes: [
      "Local DBPR / Sunbiz extracts: commercial redistribution not cleared — see data/NOTICE.md (not legal advice).",
    ],
  },
  checklist: [{ id: "estoppel", label: "Estoppel", reason: "Always request" }],
  findings: [
    finding({
      key: "flood_zone",
      label: "Flood zone",
      category: "flood",
      status: "found",
      value: "AE",
      severity: "watch",
      matchConfidence: "high",
      matchMethod: "point-in-polygon (FEMA NFHL)",
    }),
  ],
};

describe("table-export", () => {
  it("builds finding and checklist rows with evidence fields", () => {
    const rows = buildReportTableRows(sampleReport);
    const flood = rows.find((r) => r.key === "flood_zone");
    expect(flood?.status).toBe("found");
    expect(flood?.matchConfidence).toBe("high");
    expect(flood?.matchMethod).toContain("NFHL");
    expect(
      rows.some((r) => r.section === "checklist" && r.key === "estoppel"),
    ).toBe(true);
  });

  it("escapes CSV cells and serializes audit + evidence columns", () => {
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    const meta = buildReportCsvMeta(sampleReport);
    const csv = serializeReportCsv(buildReportTableRows(sampleReport), meta);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("flood_zone");
    expect(csv).toContain("estoppel");
    expect(csv).toContain("# Outcome: Needs document review");
    expect(csv).toContain("# Report ID: scr_test_table");
    expect(csv).toContain("# Rules version: 1.1.0");
    expect(csv).toContain("# Content hash:");
    expect(csv).toContain("# Compliance: Local DBPR / Sunbiz extracts");
    expect(csv).toContain("matchConfidence");
    expect(csv).toContain("high");
    expect(csv).toContain("point-in-polygon (FEMA NFHL)");
  });

  it("builds a filesystem-safe filename", () => {
    expect(reportCsvFilename("40 Alton Road, Miami Beach, FL")).toBe(
      "florida-screening-40-alton-road-miami-beach-fl.csv",
    );
  });
});
