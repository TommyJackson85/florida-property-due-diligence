import type { SunbizLookupResult } from "@/lib/providers/sunbiz/standing";
import { sunbizSearchUrl } from "@/lib/providers/sunbiz/standing";
import type { Finding, FindingSeverity } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";
import { mergeFinding } from "@/lib/rules/merge-finding";

/** Scores at or above this are treated as high-confidence name matches. */
const HIGH_NAME_SCORE = 0.95;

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

    const score = result.matchScore;
    const high = score == null || score >= HIGH_NAME_SCORE;

    return withEvidence(
      {
        key: "association_standing",
        label: "Association entity standing",
        category: "entity",
        status: "found",
        value: bits.join(" — "),
        severity: standingSeverity(m.status, latestYear, now),
        source: result.source,
        sourceUrl,
        retrievedAt: result.retrievedAt,
      },
      {
        matchMethod: high
          ? "unique normalized entity-name match against Sunbiz nonprofit snapshot"
          : "unique fuzzy entity-name match against Sunbiz nonprofit snapshot",
        matchConfidence: high ? "high" : "medium",
      },
    );
  }

  if (result.status === "not_found") {
    const asOf = result.snapshotAsOf
      ? `snapshot as of ${result.snapshotAsOf}`
      : "active nonprofit quarterly extract";
    const query = result.queryName?.trim();
    return withEvidence(
      {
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
      },
      {
        matchMethod: "no qualifying name hit in active nonprofit quarterly extract",
        matchConfidence: "high",
      },
    );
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

  return withEvidence(
    {
      key: "association_standing",
      label: "Association entity standing",
      category: "entity",
      status: "unknown",
      value: reason,
      severity: "info",
      source: result.source,
      sourceUrl,
      retrievedAt: result.retrievedAt,
    },
    {
      matchMethod: result.ambiguous
        ? "ambiguous among multiple Sunbiz name candidates"
        : "Sunbiz snapshot unavailable or entity name missing",
      matchConfidence: result.ambiguous ? "low" : "medium",
    },
  );
}

/** Merge Sunbiz finding into a full finding list by key (Sunbiz wins). */
export function mergeSunbizFinding(
  base: Finding[],
  sunbizFinding: Finding,
): Finding[] {
  return mergeFinding(base, sunbizFinding);
}
