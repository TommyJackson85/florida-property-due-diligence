/**
 * Exact source notices for OpenFEMA, Census geocoder-derived data, and FEMA NFHL.
 * Technical display only — not legal advice. No agency logos or seals.
 */

import type { Finding, Report } from "@/lib/types/report";

/** Required OpenFEMA citing sentence from the OpenFEMA Terms and Conditions. */
export const OPENFEMA_NOTICE =
  "This product uses the Federal Emergency Management Agency's OpenFEMA API, but is not endorsed by FEMA. The Federal Government or FEMA cannot vouch for the data or analyses derived from these data after the data have been retrieved from the Agency's website(s).";

export const OPENFEMA_ENDPOINT =
  "https://www.fema.gov/api/open/v1/NfipCommunityStatusBook";

/**
 * Requested Census notice. Data API terms applicability to the Geocoding
 * Services API remains unconfirmed; this sentence is shown with geocoder-derived
 * data and is not a commercial-use clearance.
 */
export const CENSUS_NOTICE =
  "This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.";

export const NFHL_SOURCE_LINE = "Source: FEMA National Flood Hazard Layer";

export const SITE_ATTRIBUTION_NOTICES = [
  OPENFEMA_NOTICE,
  CENSUS_NOTICE,
  `${NFHL_SOURCE_LINE} — effective date is the FIRM panel date on each flood result when NFHL returns it; otherwise unknown.`,
] as const;

export function nfhlNotice(effectiveDate: string | null | undefined): string {
  const date = effectiveDate?.trim();
  return date
    ? `${NFHL_SOURCE_LINE} — effective date ${date}`
    : `${NFHL_SOURCE_LINE} — effective date unknown`;
}

export function formatFirmEffectiveDate(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const iso = new Date(value).toISOString();
    return Number.isNaN(Date.parse(iso)) ? null : iso.slice(0, 10);
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
    const trimmed = value.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
  }
  return null;
}

function floodFinding(report: Report): Finding | undefined {
  return report.findings.find((finding) => finding.key === "flood_zone");
}

export function reportUsesCensus(report: Report): boolean {
  return report.geocode != null || report.location != null;
}

export function reportUsesNfhl(report: Report): boolean {
  const flood = floodFinding(report);
  if (!flood) return false;
  return (
    flood.source.includes("FEMA National Flood Hazard Layer") ||
    (flood.matchMethod ?? "").includes("NFHL") ||
    (flood.value ?? "").includes(NFHL_SOURCE_LINE)
  );
}

export function reportUsesOpenFema(report: Report): boolean {
  const flood = floodFinding(report);
  if (!flood) return false;
  return (
    flood.source.includes("OpenFEMA") ||
    (flood.value ?? "").includes("OpenFEMA") ||
    (flood.value ?? "").includes("NFIP community") ||
    Boolean(
      flood.links?.some(
        (link) =>
          link.url.includes("/api/open/") || link.url.includes("openfema"),
      ),
    )
  );
}

export function nfhlEffectiveDateFromFinding(
  finding: Finding | undefined,
): string | null {
  const value = finding?.value ?? "";
  const match = value.match(
    /Source: FEMA National Flood Hazard Layer — effective date (\d{4}-\d{2}-\d{2}|unknown)/,
  );
  if (!match || match[1] === "unknown") return null;
  return match[1] ?? null;
}

/** Notices required by the sources this screening report actually used. */
export function attributionNoticesForReport(report: Report): string[] {
  const notices: string[] = [];
  if (reportUsesOpenFema(report)) {
    const flood = floodFinding(report);
    notices.push(OPENFEMA_NOTICE);
    notices.push(`OpenFEMA endpoint: ${OPENFEMA_ENDPOINT}`);
    if (flood?.retrievedAt) {
      notices.push(`OpenFEMA access date: ${flood.retrievedAt}`);
    }
  }
  if (reportUsesCensus(report)) {
    notices.push(CENSUS_NOTICE);
  }
  if (reportUsesNfhl(report)) {
    notices.push(nfhlNotice(nfhlEffectiveDateFromFinding(floodFinding(report))));
  }
  return notices;
}

export function attributionNoticesForCheck(input: {
  firmPanelEffectiveDate?: string | null;
}): string[] {
  return [CENSUS_NOTICE, nfhlNotice(input.firmPanelEffectiveDate ?? null)];
}

export function serializeReportJson(report: Report): string {
  return `${JSON.stringify(
    {
      ...report,
      attributions: attributionNoticesForReport(report),
    },
    null,
    2,
  )}\n`;
}
