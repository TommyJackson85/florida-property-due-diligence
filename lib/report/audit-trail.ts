/**
 * Pure audit / reproducibility helpers for screening reports.
 * No network. Content hash excludes wall-clock generatedAt.
 */

import { createHash } from "node:crypto";
import { complianceNoteDetails } from "@/lib/compliance/compliance-notes";
import type {
  Finding,
  OutcomeTrigger,
  Report,
  ReportAudit,
  ReportDataSnapshots,
  ScreeningOutcome,
} from "@/lib/types/report";

/** Bump when continue / hold / pass gates, labels, or evidence guards change. */
export const RULES_VERSION = "1.3.0";

export const EMPTY_SNAPSHOTS: ReportDataSnapshots = {
  dbprCondo: null,
  dbprSirs: null,
  sunbiz: null,
};

type CanonicalFinding = {
  key: string;
  status: Finding["status"];
  severity: Finding["severity"];
  value: string | null;
  matchConfidence: Finding["matchConfidence"] | null;
  matchMethod: string | null;
};

export type ContentHashInput = {
  address: string;
  findings: Finding[];
  outcome: ScreeningOutcome;
  snapshots: ReportDataSnapshots;
  rulesVersion?: string;
};

function canonicalizeFindings(findings: Finding[]): CanonicalFinding[] {
  return [...findings]
    .map((f) => ({
      key: f.key,
      status: f.status,
      severity: f.severity,
      value: f.value,
      matchConfidence: f.matchConfidence ?? null,
      matchMethod: f.matchMethod ?? null,
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Stable JSON payload used for contentHash / reportId.
 * Omits retrievedAt and source URLs so clock skew on soft lookups does not churn the hash
 * when status/severity/value + snapshots are unchanged.
 */
export function buildCanonicalPayload(input: ContentHashInput): string {
  const body = {
    address: input.address.trim(),
    rulesVersion: input.rulesVersion ?? RULES_VERSION,
    snapshots: {
      dbprCondo: input.snapshots.dbprCondo,
      dbprSirs: input.snapshots.dbprSirs,
      sunbiz: input.snapshots.sunbiz,
    },
    outcome: input.outcome,
    findings: canonicalizeFindings(input.findings),
  };
  return JSON.stringify(body);
}

export function buildContentHash(input: ContentHashInput): string {
  return createHash("sha256")
    .update(buildCanonicalPayload(input), "utf8")
    .digest("hex");
}

export function buildReportId(contentHash: string): string {
  return `scr_${contentHash.slice(0, 20)}`;
}

export function buildWhyOutcomeItems(
  triggers: OutcomeTrigger[],
): OutcomeTrigger[] {
  return triggers.map((t) => ({
    ruleId: t.ruleId,
    findingKey: t.findingKey,
    findingLabel: t.findingLabel,
    detail: t.detail,
  }));
}

export type FinalizeAuditInput = {
  address: string;
  findings: Finding[];
  outcome: ScreeningOutcome;
  outcomeReasons: string[];
  whyOutcome: OutcomeTrigger[];
  snapshots: ReportDataSnapshots;
  /** Display only; defaults to now. */
  generatedAt?: string;
};

/**
 * Attach reportId + audit + whyOutcome to a scored report shell.
 */
export function finalizeReportAudit(
  input: FinalizeAuditInput,
): Pick<Report, "reportId" | "audit" | "whyOutcome"> {
  const contentHash = buildContentHash({
    address: input.address,
    findings: input.findings,
    outcome: input.outcome,
    snapshots: input.snapshots,
  });
  const audit: ReportAudit = {
    rulesVersion: RULES_VERSION,
    snapshots: { ...input.snapshots },
    contentHash,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    complianceNotes: complianceNoteDetails(),
  };
  return {
    reportId: buildReportId(contentHash),
    audit,
    whyOutcome: buildWhyOutcomeItems(input.whyOutcome),
  };
}
