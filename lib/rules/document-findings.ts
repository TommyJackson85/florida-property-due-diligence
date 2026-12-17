import type { DocumentAssistResult } from "@/lib/providers/documents/assist";
import type { Finding, FindingCategory } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";

const CATEGORY_BY_KEY: Record<string, FindingCategory> = {
  special_assessment: "financial",
  association_dues: "financial",
  master_insurance: "insurance",
};

/**
 * Pure mapper: document-request assist → three unknown findings with guidance.
 * Never marks assessments / dues / master policy as found from silence.
 */
export function buildDocumentAssistFindings(
  result: DocumentAssistResult,
): Finding[] {
  return result.items.map((item) =>
    withEvidence(
      {
        key: item.key,
        label: item.label,
        category: CATEGORY_BY_KEY[item.key] ?? "financial",
        status: "unknown" as const,
        value: item.guidance,
        severity: "info" as const,
        source: result.source,
        sourceUrl: result.sourceUrl,
        retrievedAt: result.retrievedAt,
        links: item.links,
      },
      {
        matchMethod:
          "document-request assist guidance only — not a filed document match",
        matchConfidence: "low",
      },
    ),
  );
}

/** Merge document-assist findings into a full finding list by key. */
export function mergeDocumentAssistFindings(
  base: Finding[],
  documentFindings: Finding[],
): Finding[] {
  if (documentFindings.length === 0) return base;
  const byKey = new Map(base.map((f) => [f.key, f]));
  for (const finding of documentFindings) {
    byKey.set(finding.key, finding);
  }
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  for (const finding of documentFindings) {
    if (!seen.has(finding.key)) ordered.push(finding);
  }
  return ordered;
}
