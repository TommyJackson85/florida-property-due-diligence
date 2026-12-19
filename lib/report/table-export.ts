/**
 * Pure helpers for tabular / CSV export of a screening report.
 * CSV opens in Excel; unknown / not found stay explicit — never cleared.
 */

import { attributionNoticesForReport } from "@/lib/report/attribution";
import {
  CATEGORY_LABELS,
  FINDING_CATEGORIES,
  OUTCOME_LABELS,
  type Finding,
  type Report,
} from "@/lib/types/report";

export type ReportTableRow = {
  section: string;
  category: string;
  key: string;
  label: string;
  status: string;
  value: string;
  severity: string;
  matchConfidence: string;
  matchMethod: string;
  source: string;
  sourceUrl: string;
};

const CSV_HEADERS = [
  "section",
  "category",
  "key",
  "label",
  "status",
  "value",
  "severity",
  "matchConfidence",
  "matchMethod",
  "source",
  "sourceUrl",
] as const;

function findingRows(findings: Finding[]): ReportTableRow[] {
  const byCategory = new Map(
    FINDING_CATEGORIES.map((c) => [c, [] as Finding[]]),
  );
  for (const finding of findings) {
    const bucket = byCategory.get(finding.category);
    if (bucket) bucket.push(finding);
    else {
      // Unknown category — still export rather than drop.
      const rows = byCategory.get("entity") ?? [];
      rows.push(finding);
    }
  }

  const rows: ReportTableRow[] = [];
  for (const category of FINDING_CATEGORIES) {
    for (const finding of byCategory.get(category) ?? []) {
      rows.push({
        section: "finding",
        category: CATEGORY_LABELS[category],
        key: finding.key,
        label: finding.label,
        status: finding.status,
        value: finding.value?.trim() || "",
        severity: finding.severity,
        matchConfidence: finding.matchConfidence ?? "",
        matchMethod: finding.matchMethod?.trim() || "",
        source: finding.source,
        sourceUrl: finding.sourceUrl,
      });
    }
  }
  return rows;
}

/**
 * Flatten report findings + checklist into export rows.
 * Checklist items use status "request" (document request — not clearance).
 */
export function buildReportTableRows(report: Report): ReportTableRow[] {
  const findings = findingRows(report.findings);
  const checklist = report.checklist.map((item) => ({
    section: "checklist",
    category: "Document request",
    key: item.id,
    label: item.label,
    status: "request",
    value: item.reason?.trim() || "",
    severity: "info",
    matchConfidence: "",
    matchMethod: "",
    source: "checklist",
    sourceUrl: "",
  }));
  return [...findings, ...checklist];
}

export function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export type ReportCsvMeta = {
  address: string;
  outcome: string;
  outcomeReasons: string[];
  reportId?: string;
  rulesVersion?: string;
  contentHash?: string;
  snapshotsLine?: string;
  complianceNotes?: string[];
  attributionNotices?: string[];
};

export function buildReportCsvMeta(report: Report): ReportCsvMeta {
  const { snapshots } = report.audit;
  const snapBits = [
    snapshots.dbprCondo ? `DBPR condo ${snapshots.dbprCondo}` : null,
    snapshots.dbprSirs ? `DBPR SIRS ${snapshots.dbprSirs}` : null,
    snapshots.sunbiz ? `Sunbiz ${snapshots.sunbiz}` : null,
  ].filter(Boolean);
  return {
    address: report.address,
    outcome: outcomeLabelForCsv(report),
    outcomeReasons: report.outcomeReasons,
    reportId: report.reportId,
    rulesVersion: report.audit.rulesVersion,
    contentHash: report.audit.contentHash,
    snapshotsLine:
      snapBits.length > 0 ? snapBits.join(" · ") : "none recorded",
    complianceNotes: report.audit.complianceNotes ?? [],
    attributionNotices: attributionNoticesForReport(report),
  };
}

/**
 * Build a UTF-8 CSV (with BOM) suitable for Excel.
 * Leading comment rows carry address / outcome / audit context.
 */
export function serializeReportCsv(
  rows: ReportTableRow[],
  meta: ReportCsvMeta,
): string {
  const lines: string[] = [
    `# Florida condo screening export`,
    `# Address: ${meta.address}`,
    `# Outcome: ${meta.outcome}`,
    `# Reasons: ${meta.outcomeReasons.join(" | ") || "(none)"}`,
    `# Report ID: ${meta.reportId ?? "(none)"}`,
    `# Rules version: ${meta.rulesVersion ?? "(none)"}`,
    `# Content hash: ${meta.contentHash ?? "(none)"}`,
    `# Snapshots: ${meta.snapshotsLine ?? "(none)"}`,
    ...(meta.complianceNotes ?? []).map((note) => `# Compliance: ${note}`),
    ...(meta.attributionNotices ?? []).map((note) => `# Attribution: ${note}`),
    `# Note: unknown / not found / request are never clearance; low confidence needs confirmation`,
    CSV_HEADERS.join(","),
  ];

  for (const row of rows) {
    lines.push(
      [
        row.section,
        row.category,
        row.key,
        row.label,
        row.status,
        row.value,
        row.severity,
        row.matchConfidence,
        row.matchMethod,
        row.source,
        row.sourceUrl,
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(","),
    );
  }

  // BOM helps Excel treat UTF-8 correctly on Windows.
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function reportCsvFilename(address: string): string {
  const slug = address
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `florida-screening-${slug || "report"}.csv`;
}

export function outcomeLabelForCsv(report: Report): string {
  return OUTCOME_LABELS[report.outcome];
}
