import type { LitigationAssistResult } from "@/lib/providers/litigation/assist";
import type { Finding } from "@/lib/types/report";

/**
 * Pure mapper: litigation manual-assist → Finding.
 * Always unknown — absence of scraped dockets is never “no litigation”.
 */
export function buildLitigationFinding(
  result: LitigationAssistResult,
): Finding {
  return {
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
  };
}

/** Merge litigation finding into a full finding list by key. */
export function mergeLitigationFinding(
  base: Finding[],
  litigationFinding: Finding,
): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  byKey.set(litigationFinding.key, litigationFinding);
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  if (!seen.has(litigationFinding.key)) ordered.push(litigationFinding);
  return ordered;
}
