import type { SunbizLookupResult } from "@/lib/providers/sunbiz/standing";
import { sunbizSearchUrl } from "@/lib/providers/sunbiz/standing";
import type { Finding, FindingSeverity } from "@/lib/types/report";

function latestReportYear(
  reports: Array<{ year: number }> | undefined,
): number | null {
  if (!reports || reports.length === 0) return null;
  return Math.max(...reports.map((r) => r.year));
}

function standingSeverity(
  statusLabel: string,
  latestYear: number | null,
  now = new Date(),
): FindingSeverity {
  const upper = statusLabel.toUpperCase();
  if (upper.includes("INACTIVE") || upper.includes("DISSOLVED")) {
    return "red_flag";
  }
  if (latestYear != null && latestYear < now.getUTCFullYear() - 1) {
    return "watch";
  }
  return "info";
}

/**
 * Pure mapper: Sunbiz standing lookup → association_standing Finding.
 * Quarterly snapshot is active-only; absence is never labeled "compliant".
 */
export function buildSunbizStandingFinding(
  result: SunbizLookupResult,
  now = new Date(),
): Finding {
  const sourceUrl = result.match
    ? sunbizSearchUrl(result.match.documentNumber)
    : result.queryName
      ? sunbizSearchUrl(result.queryName)
      : result.sourceUrl;

  if (result.status === "found" && result.match) {
    const m = result.match;
    const latestYear = latestReportYear(m.annualReports);
    const latestFiled = m.annualReports.find((r) => r.year === latestYear)
      ?.filed;
    const bits = [
      m.entityName,
      `doc ${m.documentNumber}`,
      m.status,
      m.filingType || null,
      latestYear != null
        ? `latest annual report ${latestYear}${latestFiled ? ` (filed ${latestFiled})` : ""}`
        : "annual report year not in extract",
      m.fileDate ? `filed ${m.fileDate}` : null,
    ].filter(Boolean);

    return {
      key: "association_standing",
      label: "Association entity standing",
      category: "entity",
      status: "found",
      value: bits.join(" — "),
      severity: standingSeverity(m.status, latestYear, now),
      source: result.source,
      sourceUrl,
      retrievedAt: result.retrievedAt,
    };
  }

  if (result.status === "not_found") {
    const asOf = result.snapshotAsOf
      ? `snapshot as of ${result.snapshotAsOf}`
      : "active nonprofit quarterly extract";
    const query = result.queryName?.trim();
    return {
      key: "association_standing",
      label: "Association entity standing",
      category: "entity",
      status: "not_found",
      value: query
        ? `“${query}” not found among active Florida nonprofits (${asOf}) — may be inactive, renamed, for-profit, or LLC; verify on search.sunbiz.org`
        : `Not found among active Florida nonprofits (${asOf}) — may be inactive, renamed, for-profit, or LLC; verify on search.sunbiz.org`,
      severity: "watch",
      source: result.source,
      sourceUrl,
      retrievedAt: result.retrievedAt,
      links: query
        ? [{ label: "Search Sunbiz by entity name", url: sunbizSearchUrl(query) }]
        : undefined,
    };
  }

  let reason: string;
  if (!result.queryName) {
    reason =
      "No association / managing entity name available for a Sunbiz lookup — confirm the entity name with the seller";
  } else if (!result.snapshotLoaded) {
    reason =
      "Sunbiz standing snapshot not loaded — run npm run refresh:sunbiz after downloading the nonprofit quarterly extract";
  } else if (result.ambiguous) {
    reason =
      "Multiple Sunbiz entities could match this association name — confirm the document number on search.sunbiz.org";
  } else {
    reason = "Association standing could not be confirmed from the Sunbiz snapshot";
  }

  return {
    key: "association_standing",
    label: "Association entity standing",
    category: "entity",
    status: "unknown",
    value: reason,
    severity: "info",
    source: result.source,
    sourceUrl,
    retrievedAt: result.retrievedAt,
  };
}

/** Merge Sunbiz finding into a full finding list by key (Sunbiz wins). */
export function mergeSunbizFinding(
  base: Finding[],
  sunbizFinding: Finding,
): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  byKey.set(sunbizFinding.key, sunbizFinding);
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  if (!seen.has(sunbizFinding.key)) ordered.push(sunbizFinding);
  return ordered;
}
