import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { finalizeReportAudit } from "@/lib/report/audit-trail";
import {
  CENSUS_NOTICE,
  OPENFEMA_ENDPOINT,
  OPENFEMA_NOTICE,
  SITE_ATTRIBUTION_NOTICES,
  attributionNoticesForCheck,
  attributionNoticesForReport,
  nfhlNotice,
  serializeReportJson,
} from "@/lib/report/attribution";
import { renderReportPdf } from "@/lib/report/render-pdf";
import {
  buildReportCsvMeta,
  buildReportTableRows,
  serializeReportCsv,
} from "@/lib/report/table-export";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import type { Finding, Report } from "@/lib/types/report";

const RETRIEVED_AT = "2026-12-14T12:00:00.000Z";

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

function floodFinding(): Finding {
  return {
    key: "flood_zone",
    label: "FEMA flood zone",
    category: "flood",
    status: "found",
    value:
      "Zone AE — NFIP community MIAMI BEACH, CITY OF (CID 120651) — Source: FEMA National Flood Hazard Layer — effective date 2024-02-19",
    severity: "watch",
    source: "FEMA National Flood Hazard Layer; OpenFEMA NFIP Community Status Book",
    sourceUrl: "https://www.fema.gov/flood-maps/national-flood-hazard-layer",
    retrievedAt: RETRIEVED_AT,
    links: [{ label: "OpenFEMA API endpoint", url: OPENFEMA_ENDPOINT }],
    matchMethod: "point-in-polygon (FEMA NFHL) at geocoded address",
  };
}

function sampleReport(): Report {
  const findings = [floodFinding()];
  const scored = evaluateScreeningOutcome(findings);
  const address = "40 Alton Road, Miami Beach, FL";
  const auditFields = finalizeReportAudit({
    address,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    whyOutcome: scored.triggers,
    snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
    generatedAt: RETRIEVED_AT,
  });
  return {
    address,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    checklist: [],
    geocode: {
      queryAddress: address,
      matchedAddress: "40 ALTON RD, MIAMI BEACH, FL, 33139",
      source: "US Census Bureau Geocoder",
      sourceUrl: "https://geocoding.geo.census.gov/geocoder/",
    },
    location: { lat: 25.79, lon: -80.13 },
    ...auditFields,
  };
}

function assertExportHasRequiredNotices(text: string) {
  expect(text).toContain(OPENFEMA_NOTICE);
  expect(text).toContain(OPENFEMA_ENDPOINT);
  expect(text).toContain(RETRIEVED_AT);
  expect(text).toContain(CENSUS_NOTICE);
  expect(text).toContain(nfhlNotice("2024-02-19"));
}

describe("attribution notices", () => {
  it("keeps the exact OpenFEMA, Census, and NFHL notice strings", () => {
    expect(OPENFEMA_NOTICE).toBe(
      "This product uses the Federal Emergency Management Agency's OpenFEMA API, but is not endorsed by FEMA. The Federal Government or FEMA cannot vouch for the data or analyses derived from these data after the data have been retrieved from the Agency's website(s).",
    );
    expect(CENSUS_NOTICE).toBe(
      "This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.",
    );
    expect(nfhlNotice("2024-02-19")).toBe(
      "Source: FEMA National Flood Hazard Layer — effective date 2024-02-19",
    );
    expect(SITE_ATTRIBUTION_NOTICES.join("\n")).not.toMatch(
      /logo|seal/i,
    );
  });

  it("fails conceptually if a used source notice is omitted from report exports", async () => {
    const report = sampleReport();
    const notices = attributionNoticesForReport(report);
    expect(notices).toEqual(
      expect.arrayContaining([
        OPENFEMA_NOTICE,
        `OpenFEMA endpoint: ${OPENFEMA_ENDPOINT}`,
        `OpenFEMA access date: ${RETRIEVED_AT}`,
        CENSUS_NOTICE,
        nfhlNotice("2024-02-19"),
      ]),
    );

    const csv = serializeReportCsv(
      buildReportTableRows(report),
      buildReportCsvMeta(report),
    );
    assertExportHasRequiredNotices(csv);

    const json = serializeReportJson(report);
    assertExportHasRequiredNotices(json);

    const pdf = await renderReportPdf(report, {
      generatedAt: RETRIEVED_AT,
      includeMap: false,
    });
    const pdfText = pdfTextApprox(pdf);
    expect(pdfText).toContain("not endorsed by FEMA");
    expect(pdfText).toContain("Census Bureau Data API");
    expect(pdfText).toContain("Source: FEMA National Flood Hazard Layer");
    expect(pdfText).toContain("2024-02-19");
  });

  it("requires Census and NFHL notices on the GIS check JSON payload", () => {
    const notices = attributionNoticesForCheck({
      firmPanelEffectiveDate: "2024-02-19",
    });
    expect(notices).toContain(CENSUS_NOTICE);
    expect(notices).toContain(nfhlNotice("2024-02-19"));
    expect(notices.join("\n")).not.toContain(OPENFEMA_NOTICE);
  });
});
