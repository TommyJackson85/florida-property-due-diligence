import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildSkeletonReport } from "@/lib/report/fixture";
import {
  pdfFilenameForReport,
  renderReportPdf,
} from "@/lib/report/render-pdf";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import type { Finding, Report } from "@/lib/types/report";

function sampleReport(): Report {
  const base = buildSkeletonReport("40 Alton Road, Miami Beach, FL");
  const flood: Finding = {
    key: "flood_zone",
    label: "FEMA flood zone",
    category: "flood",
    status: "found",
    value: "Zone AE — inside Special Flood Hazard Area (SFHA)",
    severity: "watch",
    source: "FEMA National Flood Hazard Layer",
    sourceUrl: "https://www.fema.gov/flood-maps/national-flood-hazard-layer",
    retrievedAt: "2026-01-01T00:00:00.000Z",
  };
  const findings = base.findings.map((f) =>
    f.key === "flood_zone" ? flood : f,
  );
  const scored = evaluateScreeningOutcome(findings);
  return {
    ...base,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    checklist: [
      {
        id: "flood_cert",
        label: "Elevation certificate / flood insurance declarations",
        reason: "Property is in an SFHA",
      },
    ],
  };
}

describe("renderReportPdf", () => {
  it("produces a valid multi-section PDF for a scored report", async () => {
    const report = sampleReport();
    const bytes = await renderReportPdf(report, {
      generatedAt: "2026-12-15T12:00:00.000Z",
    });

    expect(bytes.byteLength).toBeGreaterThan(500);
    expect(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])).toBe(
      "%PDF",
    );

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);

    // pdf-lib does not expose full text extraction; filename helper is stable.
    expect(pdfFilenameForReport(report)).toBe(
      "florida-condo-screening-40-alton-road-miami-beach-fl.pdf",
    );
  });

  it("renders a skeleton report without throwing", async () => {
    const bytes = await renderReportPdf(buildSkeletonReport());
    expect(bytes.byteLength).toBeGreaterThan(400);
  });
});
