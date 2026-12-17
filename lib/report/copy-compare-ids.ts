/**
 * Pure helper for clipboard text of both compare report IDs + hashes.
 * Provenance for notes/tickets — not a live re-run link.
 */

import type { CompareSideSummary } from "@/lib/report/compare-summary";

export type CompareIdClipboardSide = Pick<
  CompareSideSummary,
  "address" | "reportId" | "rulesVersion" | "contentHash" | "outcomeLabel"
>;

function sideBlock(label: string, side: CompareIdClipboardSide): string[] {
  return [
    `${label}:`,
    `  Report ID: ${side.reportId}`,
    `  Address: ${side.address.trim()}`,
    `  Outcome: ${side.outcomeLabel}`,
    `  Rules: ${side.rulesVersion}`,
    `  Content hash: ${side.contentHash}`,
  ];
}

/**
 * Multi-line clipboard payload for pasting both compare sides into notes.
 */
export function buildCompareIdsClipboardText(
  left: CompareIdClipboardSide,
  right: CompareIdClipboardSide,
): string {
  return [
    "Florida condo screening compare",
    ...sideBlock("Address A", left),
    ...sideBlock("Address B", right),
  ].join("\n");
}
