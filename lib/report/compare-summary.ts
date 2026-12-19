/**
 * Pure helpers for side-by-side screening comparison.
 * Comparison never treats missing / unknown as safe.
 */

import { attributionNoticesForReport } from "@/lib/report/attribution";
import { geocodeConfirmationLines } from "@/lib/report/geocode-match";
import { buildScanSummary, type ScanSummary } from "@/lib/report/scan-summary";
import { snapshotFreshnessAlerts } from "@/lib/report/snapshot-freshness";
import {
  OUTCOME_LABELS,
  type Finding,
  type Report,
  type ScreeningOutcome,
} from "@/lib/types/report";

/** High-signal keys shown in the compare table. */
export const COMPARE_FINDING_KEYS = [
  { key: "flood_zone", label: "Flood zone" },
  { key: "evacuation_zone", label: "Evacuation zone" },
  { key: "wind_design", label: "Wind design / HVHZ" },
  { key: "dbpr_condo_project", label: "DBPR condo project" },
  { key: "sirs_filing", label: "SIRS filing" },
  { key: "association_standing", label: "Association standing" },
  { key: "milestone_inspection", label: "Milestone inspection" },
  { key: "year_built", label: "Year built" },
  { key: "stories", label: "Stories" },
] as const;

export type CompareFindingCell = {
  status: Finding["status"];
  value: string | null;
  display: string;
  matchConfidence: Finding["matchConfidence"] | null;
};

export type CompareSideSummary = {
  address: string;
  reportId: string;
  rulesVersion: string;
  contentHash: string;
  snapshotsLine: string;
  /** Missing / stale local extract alerts — never treated as current. */
  freshnessAlerts: string[];
  /** Operator compliance flags from report audit (not clearance). */
  complianceNotes: string[];
  /** Exact source notices for the feeds this side used. */
  attributionNotices: string[];
  /**
   * Geocode confirmation for this side.
   * `label` is table/CSV cell text; lines are UI detail (never title-verified).
   */
  geocodeMatch: {
    label: string;
    differs: boolean;
    lines: string[];
  };
  outcome: ScreeningOutcome;
  outcomeLabel: string;
  primaryReasons: string[];
  attentionLabels: string[];
  watchCount: number;
  redFlagCount: number;
  unknownCount: number;
  notFoundCount: number;
  lowConfidenceCount: number;
  checklistCount: number;
  findings: Record<string, CompareFindingCell>;
};

function snapshotsLine(report: Report): string {
  const { snapshots } = report.audit;
  const bits = [
    snapshots.dbprCondo ? `DBPR condo ${snapshots.dbprCondo}` : null,
    snapshots.dbprSirs ? `DBPR SIRS ${snapshots.dbprSirs}` : null,
    snapshots.sunbiz ? `Sunbiz ${snapshots.sunbiz}` : null,
  ].filter(Boolean);
  return bits.length > 0 ? bits.join(" · ") : "none recorded";
}

export type CompareRow = {
  key: string;
  label: string;
  left: string;
  right: string;
  differs: boolean;
};

function findingCell(finding: Finding | undefined): CompareFindingCell {
  if (!finding) {
    return {
      status: "unknown",
      value: null,
      display: "unknown (not in report)",
      matchConfidence: null,
    };
  }
  const confidence = finding.matchConfidence ?? null;
  const confidenceSuffix =
    confidence === "low" ? " · needs confirmation" : "";
  if (finding.status === "found") {
    return {
      status: "found",
      value: finding.value,
      display: `${finding.value?.trim() || "found"}${confidenceSuffix}`,
      matchConfidence: confidence,
    };
  }
  if (finding.status === "not_found") {
    return {
      status: "not_found",
      value: null,
      display: `not found${confidenceSuffix}`,
      matchConfidence: confidence,
    };
  }
  return {
    status: "unknown",
    value: finding.value,
    display: `${finding.value?.trim() || "unknown"}${confidenceSuffix}`,
    matchConfidence: confidence,
  };
}

function findingsByKey(report: Report): Map<string, Finding> {
  return new Map(report.findings.map((f) => [f.key, f]));
}

export function buildCompareSideSummary(
  report: Report,
  now: Date = new Date(),
): CompareSideSummary {
  const scan: ScanSummary = buildScanSummary(report);
  const byKey = findingsByKey(report);
  const findings: Record<string, CompareFindingCell> = {};
  for (const row of COMPARE_FINDING_KEYS) {
    findings[row.key] = findingCell(byKey.get(row.key));
  }
  const freshnessAlerts = snapshotFreshnessAlerts(
    report.audit.snapshots,
    now,
  ).map((item) => item.detail);
  const geocode = geocodeConfirmationLines(report.geocode);
  const geocodeMatch = !report.geocode
    ? {
        label: "unknown (no geocode)",
        differs: false,
        lines: [] as string[],
      }
    : {
        label: geocode.differs
          ? "needs confirmation"
          : "matched (not a survey)",
        differs: geocode.differs,
        lines: geocode.lines,
      };
  return {
    address: report.address,
    reportId: report.reportId,
    rulesVersion: report.audit.rulesVersion,
    contentHash: report.audit.contentHash,
    snapshotsLine: snapshotsLine(report),
    freshnessAlerts,
    complianceNotes: report.audit.complianceNotes ?? [],
    attributionNotices: attributionNoticesForReport(report),
    geocodeMatch,
    outcome: scan.outcome,
    outcomeLabel: OUTCOME_LABELS[scan.outcome],
    primaryReasons: scan.primaryReasons,
    attentionLabels: scan.attention.map((f) => f.label),
    watchCount: scan.watchCount,
    redFlagCount: scan.redFlagCount,
    unknownCount: scan.unknownCount,
    notFoundCount: scan.notFoundCount,
    lowConfidenceCount: scan.lowConfidenceCount,
    checklistCount: scan.checklistCount,
    findings,
  };
}

export function buildCompareRows(
  left: CompareSideSummary,
  right: CompareSideSummary,
): CompareRow[] {
  const metricRows: CompareRow[] = [
    {
      key: "outcome",
      label: "Outcome",
      left: left.outcomeLabel,
      right: right.outcomeLabel,
      differs: left.outcome !== right.outcome,
    },
    {
      key: "report_id",
      label: "Report ID",
      left: left.reportId,
      right: right.reportId,
      differs: left.reportId !== right.reportId,
    },
    {
      key: "rules_version",
      label: "Rules version",
      left: left.rulesVersion,
      right: right.rulesVersion,
      differs: left.rulesVersion !== right.rulesVersion,
    },
    {
      key: "content_hash",
      label: "Content hash",
      left: shortenContentHash(left.contentHash),
      right: shortenContentHash(right.contentHash),
      differs: left.contentHash !== right.contentHash,
    },
    {
      key: "snapshots",
      label: "Snapshots",
      left: left.snapshotsLine,
      right: right.snapshotsLine,
      differs: left.snapshotsLine !== right.snapshotsLine,
    },
    {
      key: "geocode_match",
      label: "Geocode match",
      left: left.geocodeMatch.label,
      right: right.geocodeMatch.label,
      differs: left.geocodeMatch.label !== right.geocodeMatch.label,
    },
    {
      key: "red_flags",
      label: "Red flags",
      left: String(left.redFlagCount),
      right: String(right.redFlagCount),
      differs: left.redFlagCount !== right.redFlagCount,
    },
    {
      key: "watches",
      label: "Watches",
      left: String(left.watchCount),
      right: String(right.watchCount),
      differs: left.watchCount !== right.watchCount,
    },
    {
      key: "needs_confirmation",
      label: "Needs confirmation",
      left: String(left.lowConfidenceCount),
      right: String(right.lowConfidenceCount),
      differs: left.lowConfidenceCount !== right.lowConfidenceCount,
    },
    {
      key: "needs_attention",
      label: "Needs attention",
      left: String(left.attentionLabels.length),
      right: String(right.attentionLabels.length),
      differs: left.attentionLabels.length !== right.attentionLabels.length,
    },
    {
      key: "snapshot_alerts",
      label: "Snapshot alerts",
      left: String(left.freshnessAlerts.length),
      right: String(right.freshnessAlerts.length),
      differs: left.freshnessAlerts.length !== right.freshnessAlerts.length,
    },
    {
      key: "unknowns",
      label: "Unknowns",
      left: String(left.unknownCount),
      right: String(right.unknownCount),
      differs: left.unknownCount !== right.unknownCount,
    },
    {
      key: "not_found",
      label: "Not found",
      left: String(left.notFoundCount),
      right: String(right.notFoundCount),
      differs: left.notFoundCount !== right.notFoundCount,
    },
    {
      key: "checklist",
      label: "Doc requests",
      left: String(left.checklistCount),
      right: String(right.checklistCount),
      differs: left.checklistCount !== right.checklistCount,
    },
  ];

  const findingRows: CompareRow[] = COMPARE_FINDING_KEYS.map(({ key, label }) => {
    const l = left.findings[key]?.display ?? "unknown";
    const r = right.findings[key]?.display ?? "unknown";
    return {
      key,
      label,
      left: l,
      right: r,
      differs: l !== r,
    };
  });

  return [...metricRows, ...findingRows];
}

/** Short display for content hashes in compare cells / headers. */
export function shortenContentHash(hash: string, head = 8): string {
  const trimmed = hash.trim();
  if (!trimmed) return "(none)";
  if (trimmed.length <= head) return trimmed;
  return `${trimmed.slice(0, head)}…`;
}

/**
 * Warning when the two sides were scored under different rules versions.
 * Outcomes are not apples-to-apples until both re-run on the same rules.
 */
export function compareRulesVersionMismatchNote(
  left: Pick<CompareSideSummary, "rulesVersion">,
  right: Pick<CompareSideSummary, "rulesVersion">,
): string | null {
  if (left.rulesVersion === right.rulesVersion) return null;
  return `Rules versions differ (A ${left.rulesVersion} vs B ${right.rulesVersion}) — re-run both screenings before treating outcome differences as property differences.`;
}

/**
 * Optionally keep only rows marked differs.
 * Matching rows stay available when the filter is off — equal never means safe.
 */
export function filterCompareRows(
  rows: CompareRow[],
  options: { differsOnly: boolean },
): CompareRow[] {
  if (!options.differsOnly) return rows;
  return rows.filter((row) => row.differs);
}

export function countCompareDiffers(rows: CompareRow[]): number {
  return rows.filter((row) => row.differs).length;
}
