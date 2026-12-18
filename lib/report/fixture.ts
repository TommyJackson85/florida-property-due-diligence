import {
  EMPTY_SNAPSHOTS,
  finalizeReportAudit,
} from "@/lib/report/audit-trail";
import { applySnapshotFreshnessGate } from "@/lib/report/snapshot-freshness";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import type { Report } from "@/lib/types/report";

/** Stable timestamp so fixture tests are deterministic. */
export const FIXTURE_RETRIEVED_AT = "1970-01-01T00:00:00.000Z";

/**
 * Static demo Report for the skeleton UI.
 * All findings are `unknown` — no invented "safe" values.
 * Outcome comes from the rules engine (hold while key data is unknown /
 * snapshots are empty).
 */
export function buildSkeletonReport(
  address = "Example condo address (not yet geocoded)",
): Report {
  const findings = buildSkeletonFindings(FIXTURE_RETRIEVED_AT);
  const scored = applySnapshotFreshnessGate(
    evaluateScreeningOutcome(findings),
    EMPTY_SNAPSHOTS,
    new Date(FIXTURE_RETRIEVED_AT),
  );
  const auditFields = finalizeReportAudit({
    address,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    whyOutcome: scored.triggers,
    snapshots: EMPTY_SNAPSHOTS,
    generatedAt: FIXTURE_RETRIEVED_AT,
  });

  return {
    address,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    checklist: [],
    geocode: null,
    location: null,
    floodZoneGeometry: null,
    parcelGeometry: null,
    evacZoneGeometry: null,
    wetlandGeometry: null,
    ...auditFields,
  };
}
