/**
 * Pure evidence helpers for findings.
 * Low-confidence matches are never treated as found.
 */

import type { Finding, MatchConfidence } from "@/lib/types/report";

export type EvidenceFields = {
  matchMethod: string;
  matchConfidence: MatchConfidence;
};

const LOW_CONFIDENCE_PREFIX = "Needs confirmation (low-confidence match)";

/**
 * Attach match method + confidence, then enforce the low≠found guard.
 */
export function withEvidence(
  finding: Finding,
  evidence: EvidenceFields,
): Finding {
  return enforceLowConfidenceNeverFound({
    ...finding,
    matchMethod: evidence.matchMethod,
    matchConfidence: evidence.matchConfidence,
  });
}

/**
 * Hard rule: low confidence must never stay `found`.
 * Downgrades to `unknown` and prefixes the value for confirmation.
 * Red flags become watch so they cannot alone drive Pass.
 */
export function enforceLowConfidenceNeverFound(finding: Finding): Finding {
  if (finding.matchConfidence !== "low") return finding;
  if (finding.status !== "found") return finding;

  const raw = finding.value?.trim() ?? "";
  const value = raw
    ? raw.startsWith(LOW_CONFIDENCE_PREFIX)
      ? raw
      : `${LOW_CONFIDENCE_PREFIX}: ${raw}`
    : `${LOW_CONFIDENCE_PREFIX} — not treated as found`;

  return {
    ...finding,
    status: "unknown",
    severity: finding.severity === "red_flag" ? "watch" : finding.severity,
    value,
  };
}

/** Apply the low≠found guard across a finding list (idempotent). */
export function applyEvidenceGuards(findings: Finding[]): Finding[] {
  return findings.map(enforceLowConfidenceNeverFound);
}
