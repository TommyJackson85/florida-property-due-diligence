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

/** Primary Hold/Continue/Pass gates vs soft doc / disclaimer lines. */
export function classifyOutcomeReason(reason: string): "primary" | "soft" {
  const t = reason.trim();
  if (/^Also request docs/i.test(t)) return "soft";
  if (/^Still request documents/i.test(t)) return "soft";
  if (/^Screening only/i.test(t)) return "soft";
  return "primary";
}

export function isAttentionFinding(finding: Finding): boolean {
  if (finding.severity === "red_flag" || finding.severity === "watch") {
    return true;
  }
  // Low-confidence matches are never "found" (evidence guard) — still surface
  // them in Needs attention so confirmation work is not buried in category lists.
  if (finding.matchConfidence === "low") {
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
  /** Shortened Hold/Continue/Pass gate lines. */
  primaryReasons: string[];
  /** Soft doc / screening-disclaimer lines (muted in UI). */
  softReasons: string[];
  fullReasons: string[];
  attention: Finding[];
  watchCount: number;
  redFlagCount: number;
  unknownCount: number;
  notFoundCount: number;
  /** Findings marked low match confidence (needs confirmation). */
  lowConfidenceCount: number;
  checklistCount: number;
};

export function buildScanSummary(report: Report): ScanSummary {
  const attention = report.findings.filter(isAttentionFinding);
  const primaryReasons: string[] = [];
  const softReasons: string[] = [];
  for (const reason of report.outcomeReasons) {
    const short = shortenOutcomeReason(reason);
    if (classifyOutcomeReason(reason) === "soft") {
      softReasons.push(short);
    } else {
      primaryReasons.push(short);
    }
  }
  return {
    outcome: report.outcome,
    primaryReasons,
    softReasons,
    fullReasons: report.outcomeReasons,
    attention,
    watchCount: report.findings.filter((f) => f.severity === "watch").length,
    redFlagCount: report.findings.filter((f) => f.severity === "red_flag")
      .length,
    unknownCount: report.findings.filter((f) => f.status === "unknown").length,
    notFoundCount: report.findings.filter((f) => f.status === "not_found")
      .length,
    lowConfidenceCount: report.findings.filter(
      (f) => f.matchConfidence === "low",
    ).length,
    checklistCount: report.checklist.length,
  };
}
