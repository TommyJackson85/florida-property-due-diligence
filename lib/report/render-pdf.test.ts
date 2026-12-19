import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { finalizeReportAudit } from "@/lib/report/audit-trail";
import { buildSkeletonReport } from "@/lib/report/fixture";
import {
  pdfFilenameForReport,
  renderReportPdf,
} from "@/lib/report/render-pdf";
import {
  ENV_DATA_UNAVAILABLE_LABEL,
  unknownEnvironmentalFinding,
} from "@/lib/rules/environmental-findings";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import type { Finding, Report } from "@/lib/types/report";

/** Best-effort text scrape from pdf-lib output (FlateDecode + hex Tj). */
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
  const auditFields = finalizeReportAudit({
    address: base.address,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    whyOutcome: scored.triggers,
    snapshots: base.audit.snapshots,
    generatedAt: "2026-01-01T00:00:00.000Z",
  });
  return {
    ...base,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    ...auditFields,
    checklist: [
      {
        id: "flood_cert",
        label: "Elevation certificate / flood insurance declarations",
        reason: "Property is in an SFHA",
      },
    ],
  };
}

/** Minimal valid 1×1 PNG for embedding. */
const TINY_PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
);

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

    const asText = pdfTextApprox(bytes);
    expect(asText).toContain("Needs attention");
    expect(asText).toContain("Why this outcome");
    expect(asText).toContain("Audit trail");
    expect(asText).toContain("Compliance:");
    expect(asText).toContain("NOTICE.md");
    expect(asText).toContain("Document-request checklist");
    expect(asText).toContain("FEMA flood zone");
    // Scan parity: counts line + short review reason (not a raw statute dump).
    expect(asText).toMatch(/watch/i);
    expect(asText).toContain("Needs document review: FEMA flood zone is watch");
    expect(asText).not.toContain("Hold:");
    expect(asText).not.toContain("No hard blockers");
  });

  it("embeds an illustrative map snapshot when provided", async () => {
    const report: Report = {
      ...sampleReport(),
      location: { lat: 25.77, lon: -80.138 },
      parcelGeometry: {
        type: "Polygon",
        coordinates: [
          [
            [-80.139, 25.769],
            [-80.137, 25.769],
            [-80.137, 25.771],
            [-80.139, 25.771],
            [-80.139, 25.769],
          ],
        ],
      },
      floodZoneGeometry: {
        type: "Polygon",
        coordinates: [
          [
            [-80.14, 25.768],
            [-80.136, 25.768],
            [-80.136, 25.772],
            [-80.14, 25.772],
            [-80.14, 25.768],
          ],
        ],
      },
    };
    const bytes = await renderReportPdf(report, {
      generatedAt: "2026-12-15T12:00:00.000Z",
      mapSnapshot: {
        pngBytes: TINY_PNG,
        width: 640,
        height: 360,
        bbox: {
          west: -80.141,
          south: 25.767,
          east: -80.135,
          north: 25.773,
        },
        parcelGeometry: report.parcelGeometry ?? null,
        floodZoneGeometry: report.floodZoneGeometry ?? null,
        location: report.location!,
      },
    });
    expect(bytes.byteLength).toBeGreaterThan(800);
    const asText = pdfTextApprox(bytes);
    expect(asText).toContain("Location map");
    expect(asText).toContain("illustrative");
  });

  it("renders a skeleton report without throwing", async () => {
    const bytes = await renderReportPdf(buildSkeletonReport());
    expect(bytes.byteLength).toBeGreaterThan(400);
  });

  it("labels unknown env findings as not checked / data unavailable", async () => {
    const base = sampleReport();
    const envUnknown = [
      unknownEnvironmentalFinding(
        "nearby_contamination",
        "timed out",
        "2026-01-01T00:00:00.000Z",
      ),
      unknownEnvironmentalFinding(
        "wetlands",
        "service unavailable",
        "2026-01-01T00:00:00.000Z",
      ),
    ];
    const findings = [...base.findings, ...envUnknown];
    const scored = evaluateScreeningOutcome(findings);
    const auditFields = finalizeReportAudit({
      address: base.address,
      findings,
      outcome: scored.outcome,
      outcomeReasons: scored.reasons,
      whyOutcome: scored.triggers,
      snapshots: base.audit.snapshots,
      generatedAt: "2026-01-01T00:00:00.000Z",
    });
    const report: Report = {
      ...base,
      findings,
      outcome: scored.outcome,
      outcomeReasons: scored.reasons,
      ...auditFields,
    };

    const bytes = await renderReportPdf(report, {
      generatedAt: "2026-12-15T12:00:00.000Z",
    });
    expect(bytes.byteLength).toBeGreaterThan(500);

    const asText = pdfTextApprox(bytes);
    expect(asText).toContain(ENV_DATA_UNAVAILABLE_LABEL);
    expect(asText).toContain("Cleanup / brownfield sites");
  });
});
