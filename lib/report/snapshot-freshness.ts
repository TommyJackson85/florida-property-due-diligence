/**
 * Pure snapshot freshness checks for local DBPR / Sunbiz extracts.
 * Missing or stale snapshots are surfaced — never treated as “up to date.”
 * Stale/missing extracts also gate scoring: Continue is not allowed.
 */

import type { OutcomeEvaluation } from "@/lib/rules/outcome";
import type { OutcomeTrigger, ReportDataSnapshots } from "@/lib/types/report";

export type SnapshotFreshnessLevel = "ok" | "stale" | "missing";

export type SnapshotFreshnessKey = keyof ReportDataSnapshots;

export type SnapshotFreshnessItem = {
  key: SnapshotFreshnessKey;
  label: string;
  asOf: string | null;
  level: SnapshotFreshnessLevel;
  /** Age in whole days when parseable; null when missing / unparsable. */
  ageDays: number | null;
  detail: string;
};

/** Soft thresholds — extracts refresh on different cadences. */
export const SNAPSHOT_STALE_AFTER_DAYS: Record<SnapshotFreshnessKey, number> = {
  dbprCondo: 21,
  dbprSirs: 45,
  sunbiz: 120,
};

const LABELS: Record<SnapshotFreshnessKey, string> = {
  dbprCondo: "DBPR condo",
  dbprSirs: "DBPR SIRS",
  sunbiz: "Sunbiz",
};

const KEYS: SnapshotFreshnessKey[] = ["dbprCondo", "dbprSirs", "sunbiz"];

/**
 * Parse snapshot “as of” strings (ISO timestamps or YYYY-MM-DD).
 * Returns UTC calendar day as a Date at 00:00 UTC, or null.
 */
export function parseSnapshotAsOf(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dayOnly) {
    const y = Number(dayOnly[1]);
    const m = Number(dayOnly[2]);
    const d = Number(dayOnly[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return null;
  return new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()),
  );
}

function utcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function ageDaysBetween(asOf: Date, now: Date): number {
  const ms = utcDay(now).getTime() - asOf.getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

/**
 * Evaluate freshness for each local snapshot feeding the screening.
 */
export function evaluateSnapshotFreshness(
  snapshots: ReportDataSnapshots,
  now: Date = new Date(),
): SnapshotFreshnessItem[] {
  return KEYS.map((key) => {
    const label = LABELS[key];
    const asOf = snapshots[key];
    const parsed = parseSnapshotAsOf(asOf);
    const limit = SNAPSHOT_STALE_AFTER_DAYS[key];

    if (!asOf || !parsed) {
      return {
        key,
        label,
        asOf: asOf ?? null,
        level: "missing" as const,
        ageDays: null,
        detail: asOf
          ? `${label} snapshot date could not be parsed (${asOf}) — refresh before relying on this screen`
          : `${label} snapshot not loaded — refresh local extracts before relying on this screen`,
      };
    }

    const ageDays = ageDaysBetween(parsed, now);
    if (ageDays > limit) {
      return {
        key,
        label,
        asOf,
        level: "stale" as const,
        ageDays,
        detail: `${label} snapshot is ${ageDays} day${ageDays === 1 ? "" : "s"} old (stale after ${limit}) — refresh before relying on this screen`,
      };
    }

    return {
      key,
      label,
      asOf,
      level: "ok" as const,
      ageDays,
      detail: `${label} snapshot age ${ageDays} day${ageDays === 1 ? "" : "s"} (ok within ${limit})`,
    };
  });
}

/** Items that should be highlighted (missing or stale). */
export function snapshotFreshnessAlerts(
  snapshots: ReportDataSnapshots,
  now: Date = new Date(),
): SnapshotFreshnessItem[] {
  return evaluateSnapshotFreshness(snapshots, now).filter(
    (item) => item.level !== "ok",
  );
}

function freshnessTrigger(detail: string): OutcomeTrigger {
  return {
    ruleId: "hold_stale_snapshots",
    detail,
  };
}

/**
 * Fail closed on missing/stale local extracts: never allow Continue.
 * Pass (material blockers) is preserved; Hold gains an explicit freshness reason.
 */
export function applySnapshotFreshnessGate(
  scored: OutcomeEvaluation,
  snapshots: ReportDataSnapshots,
  now: Date = new Date(),
): OutcomeEvaluation {
  const alerts = snapshotFreshnessAlerts(snapshots, now);
  if (alerts.length === 0) return scored;

  const labels = alerts.map((item) => item.label).join(", ");
  const detail = `Local extracts missing or stale (${labels}) — refresh before treating this screen as current`;
  const trigger = freshnessTrigger(detail);

  if (scored.outcome === "pass") {
    return {
      ...scored,
      reasons: [...scored.reasons, `Also note: ${detail}`],
      triggers: [...scored.triggers, trigger],
    };
  }

  if (scored.outcome === "continue") {
    return {
      outcome: "hold",
      reasons: [
        `Needs document review: ${detail}`,
        "Screening only — stale or missing snapshots are never treated as current",
      ],
      triggers: [trigger],
    };
  }

  return {
    outcome: "hold",
    reasons: [`Needs document review: ${detail}`, ...scored.reasons],
    triggers: [trigger, ...scored.triggers],
  };
}
