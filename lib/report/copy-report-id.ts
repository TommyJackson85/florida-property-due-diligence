/**
 * Pure helper for clipboard text of a screening report ID + hash.
 * Shareable provenance only — not a live re-run link.
 */

import type { Report } from "@/lib/types/report";

export type ReportIdClipboardInput = Pick<Report, "reportId" | "address"> & {
  audit: Pick<Report["audit"], "contentHash" | "rulesVersion">;
};

/**
 * Multi-line clipboard payload for pasting into notes / tickets.
 */
export function buildReportIdClipboardText(
  report: ReportIdClipboardInput,
): string {
  return [
    `Report ID: ${report.reportId}`,
    `Address: ${report.address.trim()}`,
    `Rules: ${report.audit.rulesVersion}`,
    `Content hash: ${report.audit.contentHash}`,
  ].join("\n");
}
