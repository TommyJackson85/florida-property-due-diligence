import type { LitigationAssistResult } from "@/lib/providers/litigation/assist";
import type { Finding } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";
import { mergeFinding } from "@/lib/rules/merge-finding";

/**
 * Pure mapper: litigation manual-assist → Finding.
 * Always unknown — absence of scraped dockets is never “no litigation”.
 */
export function buildLitigationFinding(
  result: LitigationAssistResult,
): Finding {
  return withEvidence(
    {
      key: "litigation",
      label: "Association litigation",
      category: "litigation",
      status: "unknown",
      value: result.guidance,
      severity: "watch",
      source: result.source,
      sourceUrl: result.sourceUrl,
      retrievedAt: result.retrievedAt,
      links: result.links,
    },
    {
      matchMethod: "manual clerk-portal assist links only — not a docket match",
      matchConfidence: "low",
    },
  );
}

/** Merge litigation finding into a full finding list by key. */
export function mergeLitigationFinding(
  base: Finding[],
  litigationFinding: Finding,
): Finding[] {
  return mergeFinding(base, litigationFinding);
}
