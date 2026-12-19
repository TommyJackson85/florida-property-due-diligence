/**
 * Pure helpers for CSV export of a side-by-side compare.
 * Unknown / not found / needs confirmation stay explicit — never clearance.
 */

import { escapeCsvCell } from "@/lib/report/table-export";
import type {
  CompareRow,
  CompareSideSummary,
} from "@/lib/report/compare-summary";

const CSV_HEADERS = ["key", "label", "address_a", "address_b", "differs"] as const;

export type CompareCsvSideMeta = Pick<
  CompareSideSummary,
  | "address"
  | "reportId"
  | "rulesVersion"
  | "contentHash"
  | "snapshotsLine"
  | "freshnessAlerts"
  | "complianceNotes"
  | "attributionNotices"
  | "attentionLabels"
  | "geocodeMatch"
  | "outcomeLabel"
  | "lowConfidenceCount"
>;

/**
 * UTF-8 CSV (with BOM) for Excel. Comment rows carry both sides' audit context.
 */
export function serializeCompareCsv(
  rows: CompareRow[],
  left: CompareCsvSideMeta,
  right: CompareCsvSideMeta,
): string {
  const lines: string[] = [
    `# Florida condo screening compare export`,
    `# Address A: ${left.address}`,
    `# Address B: ${right.address}`,
    `# Outcome A: ${left.outcomeLabel}`,
    `# Outcome B: ${right.outcomeLabel}`,
    `# Report ID A: ${left.reportId}`,
    `# Report ID B: ${right.reportId}`,
    `# Rules version A: ${left.rulesVersion}`,
    `# Rules version B: ${right.rulesVersion}`,
    `# Content hash A: ${left.contentHash}`,
    `# Content hash B: ${right.contentHash}`,
    `# Snapshots A: ${left.snapshotsLine}`,
    `# Snapshots B: ${right.snapshotsLine}`,
    `# Needs confirmation A: ${left.lowConfidenceCount}`,
    `# Needs confirmation B: ${right.lowConfidenceCount}`,
    `# Needs attention A: ${left.attentionLabels.length}`,
    `# Needs attention B: ${right.attentionLabels.length}`,
    `# Snapshot alerts A: ${left.freshnessAlerts.length}`,
    `# Snapshot alerts B: ${right.freshnessAlerts.length}`,
    ...left.complianceNotes.map((note) => `# Compliance A: ${note}`),
    ...right.complianceNotes.map((note) => `# Compliance B: ${note}`),
    ...(left.attributionNotices ?? []).map((note) => `# Attribution A: ${note}`),
    ...(right.attributionNotices ?? []).map(
      (note) => `# Attribution B: ${note}`,
    ),
    `# Geocode match A: ${left.geocodeMatch.label}`,
    `# Geocode match B: ${right.geocodeMatch.label}`,
    `# Note: unknown / not found never count as safe; needs attention includes low confidence and other scan flags; stale/missing snapshots are not current; geocode is not a title survey; differs=true highlights mismatches only`,
    CSV_HEADERS.join(","),
  ];

  for (const row of rows) {
    lines.push(
      [
        row.key,
        row.label,
        row.left,
        row.right,
        row.differs ? "true" : "false",
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(","),
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function compareCsvFilename(
  addressA: string,
  addressB: string,
): string {
  const slug = (address: string) =>
    address
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);
  const a = slug(addressA) || "a";
  const b = slug(addressB) || "b";
  return `florida-compare-${a}-vs-${b}.csv`;
}
