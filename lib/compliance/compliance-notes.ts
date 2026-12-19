/**
 * Operator-facing compliance notes attached to report audit.
 * Technical flags only — not legal advice / not clearance.
 */

import {
  complianceItemsNeedingCounsel,
  complianceOpenItemsByStatus,
} from "./open-items";
import { snapshotRedistributionUncleared } from "./snapshot-redistribution";

/** Stable note ids for tests / UI keys. */
export type ComplianceNote = {
  id: string;
  detail: string;
};

/**
 * Build compliance notes for the current product configuration.
 * Pure — no network. Notes are excluded from contentHash.
 */
export function buildComplianceNotes(): ComplianceNote[] {
  const notes: ComplianceNote[] = [];

  if (snapshotRedistributionUncleared()) {
    notes.push({
      id: "snapshot_redistribution_uncleared",
      detail:
        "Local DBPR / Sunbiz extracts: commercial redistribution not cleared; raw files are not committed or publicly served — see data/NOTICE.md (not legal advice).",
    });
  }

  notes.push({
    id: "no_react_leaflet",
    detail:
      "Report map uses Leaflet (BSD-2-Clause) only — react-leaflet (Hippocratic-2.1) is not a dependency.",
  });

  for (const item of complianceOpenItemsByStatus("do_not_merge")) {
    const pr = item.pr != null ? ` (PR #${item.pr})` : "";
    notes.push({
      id: `open_${item.id}`,
      detail: `Do not merge${pr}: ${item.title} — use manual download + identifying UA only.`,
    });
  }

  const counselCount = complianceItemsNeedingCounsel().length;
  if (counselCount > 0) {
    notes.push({
      id: "open_needs_counsel",
      detail: `${counselCount} compliance item(s) still need counsel review — see lib/compliance/open-items.ts (not legal advice).`,
    });
  }

  return notes;
}

export function complianceNoteDetails(
  notes: ComplianceNote[] = buildComplianceNotes(),
): string[] {
  return notes.map((n) => n.detail);
}
