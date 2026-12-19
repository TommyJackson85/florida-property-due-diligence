import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { finalizeReportAudit } from "@/lib/report/audit-trail";
import {
  OUTCOME_SCREENING_NOTE,
  REPORT_DISCLAIMER,
} from "@/lib/report/disclaimer";
import { renderReportPdf } from "@/lib/report/render-pdf";
import { buildScanSummary } from "@/lib/report/scan-summary";
import {
  buildReportCsvMeta,
  buildReportTableRows,
  serializeReportCsv,
} from "@/lib/report/table-export";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import { buildMilestoneFinding } from "@/lib/rules/milestone";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import { OUTCOME_LABELS, type Finding, type Report } from "@/lib/types/report";

const RETRIEVED_AT = "2026-12-14T12:00:00.000Z";
const GENERATED_AT = "2026-12-14T12:00:00.000Z";
const ADDRESS = "40 Alton Road, Miami Beach, FL";

function patch(
  findings: Finding[],
  key: string,
  overrides: Partial<Finding>,
): Finding[] {
  return findings.map((f) =>
    f.key === key
      ? {
          ...f,
          ...overrides,
          key,
          source: overrides.source ?? f.source ?? "test",
          sourceUrl: overrides.sourceUrl ?? f.sourceUrl ?? "https://example.com",
          retrievedAt: overrides.retrievedAt ?? RETRIEVED_AT,
        }
      : f,
  );
}

function continueFindings(): Finding[] {
  let findings = buildSkeletonFindings(RETRIEVED_AT);
  findings = patch(findings, "property_use", {
    status: "found",
    value: "Condominium (DOR UC 004) — condominium",
    severity: "info",
  });
  findings = patch(findings, "dbpr_condo_project", {
    status: "found",
    value: "EXAMPLE CONDO (PR1) — Approved / Recorded",
    severity: "info",
  });
  findings = patch(findings, "flood_zone", {
    status: "found",
    value: "Zone X — outside SFHA on the mapped floodplain",
    severity: "info",
  });
  findings = patch(findings, "association_standing", {
    status: "found",
    value: "EXAMPLE ASSOCIATION — ACTIVE — DOMNP — latest annual report 2026",
    severity: "info",
  });
  findings = patch(findings, "sirs_filing", {
    status: "found",
    value: "EXAMPLE ASSN — list: submitted July 2025 or later",
    severity: "info",
  });
  findings = patch(findings, "year_built", {
    status: "found",
    value: "2005",
    severity: "info",
  });
  const milestone = buildMilestoneFinding({
    yearBuilt: 2005,
    declarationYear: null,
    storiesAtLeastThree: true,
    isCondoOrCoop: true,
    asOf: new Date(RETRIEVED_AT),
    retrievedAt: RETRIEVED_AT,
  });
  findings = patch(findings, "milestone_inspection", milestone);
  for (const key of [
    "stories",
    "special_assessment",
    "association_dues",
    "master_insurance",
    "litigation",
    "assessed_value",
    "last_sale",
    "evacuation_zone",
    "wind_design",
    "nearby_contamination",
    "storage_tanks",
    "wetlands",
    "sinkhole_hazard",
    "cccl_proximity",
  ]) {
    findings = patch(findings, key, {
      status: "not_found",
      value: "Not found on this screen",
      severity: "info",
    });
  }
  return findings;
}

function holdFindings(): Finding[] {
  return patch(continueFindings(), "flood_zone", {
    status: "found",
    value: "Zone AE — inside Special Flood Hazard Area (SFHA)",
    severity: "watch",
  });
}

function scoredReport(findings: Finding[]): Report {
  const scored = evaluateScreeningOutcome(findings);
  const snapshots = {
    dbprCondo: "2026-12-14T00:00:00.000Z",
    dbprSirs: "2026-12-01T00:00:00.000Z",
    sunbiz: "2026-11-01",
  };
  const auditFields = finalizeReportAudit({
    address: ADDRESS,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    whyOutcome: scored.triggers,
    snapshots,
    generatedAt: GENERATED_AT,
  });
  return {
    address: ADDRESS,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    checklist: [],
    geocode: null,
    location: null,
    floodZoneGeometry: null,
    parcelGeometry: null,
    evacZoneGeometry: null,
    wetlandGeometry: null,
    ...auditFields,
  };
}

function pdfTextApprox(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  const binary = buf.toString("binary");
  const parts: string[] = [];
  let pos = 0;
  while (true) {
    const start = binary.indexOf("stream", pos);
    if (start < 0) break;
    let dataStart = start + "stream".length;
    if (binary[dataStart] === "\r") dataStart += 1;
    if (binary[dataStart] === "\n") dataStart += 1;
    const end = binary.indexOf("endstream", dataStart);
    if (end < 0) break;
    const chunk = buf.subarray(dataStart, end);
    try {
      const inflated = inflateSync(chunk).toString("latin1");
      parts.push(inflated);
      for (const match of inflated.matchAll(/<([0-9A-Fa-f]+)>/g)) {
        parts.push(Buffer.from(match[1]!, "hex").toString("latin1"));
      }
    } catch {
      /* not a flate stream */
    }
    pos = end + "endstream".length;
  }
  return parts.join("\n");
}

function jsonWording(report: Report) {
  const milestone = report.findings.find((f) => f.key === "milestone_inspection");
  return {
    outcome: report.outcome,
    outcomeLabel: OUTCOME_LABELS[report.outcome],
    outcomeReasons: report.outcomeReasons,
    milestone: milestone
      ? {
          key: milestone.key,
          status: milestone.status,
          value: milestone.value,
          source: milestone.source,
          sourceUrl: milestone.sourceUrl,
          retrievedAt: milestone.retrievedAt,
        }
      : null,
  };
}

function assertNoBannedWording(text: string) {
  expect(text).not.toContain("Hold:");
  expect(text).not.toContain("No hard blockers");
  expect(text).not.toMatch(/no hard blockers/i);
}

describe("outcome wording snapshots", () => {
  it("snapshots UI copy for outcome labels and disclaimers", () => {
    const ui = {
      labels: OUTCOME_LABELS,
      screeningNote: OUTCOME_SCREENING_NOTE,
      disclaimer: REPORT_DISCLAIMER,
    };
    expect(ui).toMatchSnapshot();
    assertNoBannedWording(JSON.stringify(ui));
    expect(OUTCOME_LABELS.continue).toBe(
      "No screened issues found in checked sources. Not a clearance.",
    );
  });

  it("snapshots continue wording in JSON, CSV, and PDF", async () => {
    const report = scoredReport(continueFindings());
    expect(report.outcome).toBe("continue");
    const milestone = report.findings.find((f) => f.key === "milestone_inspection");
    expect(milestone?.value).toMatch(/Estimate:.*Dec 31,/);

    const json = jsonWording(report);
    expect(json).toMatchSnapshot();
    assertNoBannedWording(JSON.stringify(json));

    const csv = serializeReportCsv(
      buildReportTableRows(report),
      buildReportCsvMeta(report),
    );
    expect(csv).toMatchSnapshot();
    assertNoBannedWording(csv);
    expect(csv).toContain(OUTCOME_LABELS.continue);
    expect(csv).toContain("Estimate:");

    const pdfBytes = await renderReportPdf(report, {
      generatedAt: GENERATED_AT,
      includeMap: false,
    });
    const pdfText = pdfTextApprox(pdfBytes);
    const pdfWording = {
      outcomeLabel: OUTCOME_LABELS[report.outcome],
      primaryReasons: buildScanSummary(report).primaryReasons,
      screeningNote: OUTCOME_SCREENING_NOTE,
      milestoneValue: milestone?.value ?? null,
    };
    expect(pdfWording).toMatchSnapshot();
    expect(pdfText).toContain("Not a clearance");
    expect(pdfText).toContain("Estimate:");
    assertNoBannedWording(pdfText);
  });

  it("snapshots hold wording without a Hold: prefix", async () => {
    const report = scoredReport(holdFindings());
    expect(report.outcome).toBe("hold");
    expect(
      report.outcomeReasons.some((reason) =>
        reason.startsWith("Needs document review:"),
      ),
    ).toBe(true);

    const json = jsonWording(report);
    expect(json).toMatchSnapshot();
    assertNoBannedWording(JSON.stringify(json));

    const csv = serializeReportCsv(
      buildReportTableRows(report),
      buildReportCsvMeta(report),
    );
    expect(csv).toMatchSnapshot();
    assertNoBannedWording(csv);
    expect(csv).toContain("Needs document review:");
    expect(csv).toContain("Estimate:");

    const pdfBytes = await renderReportPdf(report, {
      generatedAt: GENERATED_AT,
      includeMap: false,
    });
    const pdfText = pdfTextApprox(pdfBytes);
    const pdfWording = {
      outcomeLabel: OUTCOME_LABELS[report.outcome],
      primaryReasons: buildScanSummary(report).primaryReasons,
      screeningNote: OUTCOME_SCREENING_NOTE,
      milestoneValue: report.findings.find((f) => f.key === "milestone_inspection")
        ?.value ?? null,
    };
    expect(pdfWording).toMatchSnapshot();
    expect(pdfText).toContain("Needs document review");
    expect(pdfText).toContain("Estimate:");
    assertNoBannedWording(pdfText);
  });
});
