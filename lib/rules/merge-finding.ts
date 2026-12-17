import type { Finding } from "@/lib/types/report";

/**
 * Replace or append a finding by `key`, preserving the base list order.
 * Pure — no network. Missing keys are appended after existing findings.
 */
export function mergeFinding(base: Finding[], next: Finding): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  byKey.set(next.key, next);
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const replacement = byKey.get(finding.key) ?? finding;
    ordered.push(replacement);
    seen.add(replacement.key);
  }
  if (!seen.has(next.key)) ordered.push(next);
  return ordered;
}

/**
 * Merge multiple findings by key (each `next` wins over prior for its key).
 * Later items in `nextFindings` win when keys collide.
 */
export function mergeFindings(
  base: Finding[],
  nextFindings: Finding[],
): Finding[] {
  let merged = base;
  for (const finding of nextFindings) {
    merged = mergeFinding(merged, finding);
  }
  return merged;
}
