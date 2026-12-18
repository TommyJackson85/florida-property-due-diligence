/**
 * Pure helpers for browser-print compare copies.
 * Paper output is a snapshot — not a live re-run.
 */

import type { CompareSideSummary } from "@/lib/report/compare-summary";

export type ComparePrintSide = Pick<
  CompareSideSummary,
  "address" | "outcomeLabel" | "reportId" | "snapshotsLine"
>;

/** One-line print masthead for the compare sheet. */
export function buildComparePrintHeadline(
  left: ComparePrintSide,
  right: ComparePrintSide,
): string {
  return `Compare: ${left.outcomeLabel} (${left.address.trim()}) vs ${right.outcomeLabel} (${right.address.trim()})`;
}

/** Short provenance line under the print masthead. */
export function buildComparePrintProvenance(
  left: ComparePrintSide,
  right: ComparePrintSide,
): string {
  return `Report IDs ${left.reportId} · ${right.reportId} — paper snapshot; unknown / not found never count as safe. Screening only — not legal, financial, or insurance advice; not endorsed by FEMA or other agencies.`;
}

/** Local extract as-of lines for print (never implies “current”). */
export function buildComparePrintSnapshots(
  left: ComparePrintSide,
  right: ComparePrintSide,
): string {
  return `Snapshots A: ${left.snapshotsLine} · B: ${right.snapshotsLine}`;
}
