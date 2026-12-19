import { describe, expect, it } from "vitest";
import type { OutcomeEvaluation } from "@/lib/rules/outcome";
import type { ReportDataSnapshots } from "@/lib/types/report";
import {
  applySnapshotFreshnessGate,
  evaluateSnapshotFreshness,
  parseSnapshotAsOf,
  snapshotFreshnessAlerts,
} from "./snapshot-freshness";

const now = new Date("2026-12-17T15:00:00.000Z");

describe("parseSnapshotAsOf", () => {
  it("parses day-only and ISO timestamps to UTC calendar days", () => {
    expect(parseSnapshotAsOf("2026-10-06")?.toISOString()).toBe(
      "2026-10-06T00:00:00.000Z",
    );
    expect(parseSnapshotAsOf("2026-12-14T12:30:00.000Z")?.toISOString()).toBe(
      "2026-12-14T00:00:00.000Z",
    );
    expect(parseSnapshotAsOf(null)).toBeNull();
    expect(parseSnapshotAsOf("not-a-date")).toBeNull();
  });
});

describe("evaluateSnapshotFreshness", () => {
  it("marks missing and stale snapshots", () => {
    const snapshots: ReportDataSnapshots = {
      dbprCondo: "2026-12-14T00:00:00.000Z",
      dbprSirs: null,
      sunbiz: "2026-06-01",
    };
    const items = evaluateSnapshotFreshness(snapshots, now);
    expect(items.find((i) => i.key === "dbprCondo")?.level).toBe("ok");
    expect(items.find((i) => i.key === "dbprSirs")?.level).toBe("missing");
    expect(items.find((i) => i.key === "sunbiz")?.level).toBe("stale");
    expect(items.find((i) => i.key === "sunbiz")?.ageDays).toBeGreaterThan(120);
  });

  it("snapshotFreshnessAlerts omits ok rows", () => {
    const snapshots: ReportDataSnapshots = {
      dbprCondo: "2026-12-10T00:00:00.000Z",
      dbprSirs: "2026-12-01T00:00:00.000Z",
      sunbiz: "2026-11-01",
    };
    expect(snapshotFreshnessAlerts(snapshots, now)).toHaveLength(0);
  });
});

describe("applySnapshotFreshnessGate", () => {
  const fresh: ReportDataSnapshots = {
    dbprCondo: "2026-12-14T00:00:00.000Z",
    dbprSirs: "2026-12-01T00:00:00.000Z",
    sunbiz: "2026-11-01",
  };
  const stale: ReportDataSnapshots = {
    dbprCondo: "2026-12-14T00:00:00.000Z",
    dbprSirs: null,
    sunbiz: "2026-06-01",
  };

  const continueScore: OutcomeEvaluation = {
    outcome: "continue",
    reasons: ["No screened issues found in checked sources. Not a clearance."],
    triggers: [{ ruleId: "continue_gates_clear", detail: "clear" }],
  };

  it("leaves Continue unchanged when snapshots are fresh", () => {
    const scored = applySnapshotFreshnessGate(continueScore, fresh, now);
    expect(scored.outcome).toBe("continue");
    expect(scored.triggers.some((t) => t.ruleId === "hold_stale_snapshots")).toBe(
      false,
    );
  });

  it("downgrades Continue to Hold when snapshots are missing or stale", () => {
    const scored = applySnapshotFreshnessGate(continueScore, stale, now);
    expect(scored.outcome).toBe("hold");
    expect(scored.triggers[0]?.ruleId).toBe("hold_stale_snapshots");
    expect(scored.reasons[0]?.toLowerCase()).toContain("stale");
  });

  it("keeps Pass but notes freshness", () => {
    const passScore: OutcomeEvaluation = {
      outcome: "pass",
      reasons: ["Pass: hard red-flag"],
      triggers: [{ ruleId: "pass_red_flag_finding", detail: "flag" }],
    };
    const scored = applySnapshotFreshnessGate(passScore, stale, now);
    expect(scored.outcome).toBe("pass");
    expect(scored.triggers.some((t) => t.ruleId === "hold_stale_snapshots")).toBe(
      true,
    );
  });
});
