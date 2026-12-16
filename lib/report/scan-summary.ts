/**
 * Pure helpers for scan-friendly report UI (short reasons + attention list).
 */

import type { Finding, Report, ScreeningOutcome } from "@/lib/types/report";

/** Condo-screening keys that matter even when severity is only info. */
const MATERIAL_NOT_FOUND_KEYS = new Set([
  "dbpr_condo_project",
  "sirs_filing",
  "association_standing",
  "flood_zone",
  "milestone_inspection",
]);

/**
 * Collapse long rule reasons (especially milestone parentheticals) for scanning.
 * Full text can still be shown under a details disclosure.
 */
export function shortenOutcomeReason(reason: string, max = 140): string {
  const trimmed = reason.trim();
  if (!trimmed) return trimmed;

  const paren = trimmed.indexOf(" (");
  if (paren >= 24 && paren <= max) {
    return trimmed.slice(0, paren);
  }

  if (trimmed.length <= max) return trimmed;

  const cut = trimmed.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  const end = lastSpace > 40 ? lastSpace : max;
  return `${cut.slice(0, end).trimEnd()}…`;
}

export function isAttentionFinding(finding: Finding): boolean {
  if (finding.severity === "red_flag" || finding.severity === "watch") {
    return true;
  }
  if (
    finding.status === "not_found" &&
    MATERIAL_NOT_FOUND_KEYS.has(finding.key)
  ) {
    return true;
  }
  return false;
}

export type ScanSummary = {
  outcome: ScreeningOutcome;
  shortReasons: string[];
  fullReasons: string[];
  attention: Finding[];
  watchCount: number;
  redFlagCount: number;
  unknownCount: number;
  notFoundCount: number;
  checklistCount: number;
};

export function buildScanSummary(report: Report): ScanSummary {
  const attention = report.findings.filter(isAttentionFinding);
  return {
    outcome: report.outcome,
    shortReasons: report.outcomeReasons.map((r) => shortenOutcomeReason(r)),
    fullReasons: report.outcomeReasons,
    attention,
    watchCount: report.findings.filter((f) => f.severity === "watch").length,
    redFlagCount: report.findings.filter((f) => f.severity === "red_flag")
      .length,
    unknownCount: report.findings.filter((f) => f.status === "unknown").length,
    notFoundCount: report.findings.filter((f) => f.status === "not_found")
      .length,
    checklistCount: report.checklist.length,
  };
}
