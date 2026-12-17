import { describe, expect, it } from "vitest";
import type { Finding, Report } from "@/lib/types/report";
import {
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
  outcomeReasons: ['Hold: flood zone is "AE"'],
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
    rulesVersion: "1.0.0",
    snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
    contentHash: "0".repeat(64),
    generatedAt: "2026-12-17T00:00:00.000Z",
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
    }),
  ],
};

describe("table-export", () => {
  it("builds finding and checklist rows", () => {
    const rows = buildReportTableRows(sampleReport);
    expect(rows.some((r) => r.key === "flood_zone" && r.status === "found")).toBe(
      true,
    );
    expect(
      rows.some((r) => r.section === "checklist" && r.key === "estoppel"),
    ).toBe(true);
  });

  it("escapes CSV cells and serializes with BOM", () => {
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    const csv = serializeReportCsv(buildReportTableRows(sampleReport), {
      address: sampleReport.address,
      outcome: "Hold",
      outcomeReasons: sampleReport.outcomeReasons,
    });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("flood_zone");
    expect(csv).toContain("estoppel");
    expect(csv).toContain("# Outcome: Hold");
  });

  it("builds a filesystem-safe filename", () => {
    expect(reportCsvFilename("40 Alton Road, Miami Beach, FL")).toBe(
      "florida-screening-40-alton-road-miami-beach-fl.csv",
    );
  });
});
