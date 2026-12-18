import { describe, expect, it } from "vitest";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import type { Finding } from "@/lib/types/report";
import {
  RULES_VERSION,
  buildCanonicalPayload,
  buildContentHash,
  buildReportId,
  finalizeReportAudit,
  EMPTY_SNAPSHOTS,
} from "./audit-trail";

const retrievedAt = "2026-12-17T12:00:00.000Z";

function patch(
  findings: Finding[],
  key: string,
  overrides: Partial<Finding>,
): Finding[] {
  return findings.map((f) =>
    f.key === key
      ? {
          ...f,
          ...overrides,
          key,
          source: overrides.source ?? f.source ?? "test",
          sourceUrl: overrides.sourceUrl ?? f.sourceUrl ?? "",
          retrievedAt: overrides.retrievedAt ?? retrievedAt,
        }
      : f,
  );
}

function condoReadyBase(): Finding[] {
  let findings = buildSkeletonFindings(retrievedAt);
  findings = patch(findings, "property_use", {
    status: "found",
    value: "Condominium (DOR UC 004) — condominium",
    severity: "info",
  });
  findings = patch(findings, "dbpr_condo_project", {
    status: "found",
    value: "EXAMPLE CONDO (PR1) — Approved / Recorded",
    severity: "info",
  });
  findings = patch(findings, "flood_zone", {
    status: "found",
    value: "Zone X — outside SFHA on the mapped floodplain",
    severity: "info",
  });
  findings = patch(findings, "association_standing", {
    status: "found",
    value: "EXAMPLE ASSOCIATION — ACTIVE — DOMNP — latest annual report 2026",
    severity: "info",
  });
  findings = patch(findings, "sirs_filing", {
    status: "found",
    value: "EXAMPLE ASSN — list: submitted July 2025 or later",
    severity: "info",
  });
  findings = patch(findings, "milestone_inspection", {
    status: "found",
    value: "Estimated initial deadline 2035 (proxy ages)",
    severity: "info",
  });
  findings = patch(findings, "year_built", {
    status: "found",
    value: "2005",
    severity: "info",
  });
  return findings;
}

describe("audit trail reproducibility", () => {
  it("same address + findings + snapshots yield the same hash, id, and outcome", () => {
    const address = "40 ALTON RD, MIAMI BEACH, FL";
    const snapshots = {
      dbprCondo: "2026-12-01T00:00:00.000Z",
      dbprSirs: "2026-12-01T00:00:00.000Z",
      sunbiz: "2026-10-06",
    };
    const findingsA = condoReadyBase();
    const findingsB = condoReadyBase();
    const scoredA = evaluateScreeningOutcome(findingsA);
    const scoredB = evaluateScreeningOutcome(findingsB);

    expect(scoredA.outcome).toBe(scoredB.outcome);
    expect(scoredA.triggers.map((t) => t.ruleId)).toEqual(
      scoredB.triggers.map((t) => t.ruleId),
    );

    const hashA = buildContentHash({
      address,
      findings: findingsA,
      outcome: scoredA.outcome,
      snapshots,
    });
    const hashB = buildContentHash({
      address,
      findings: findingsB,
      outcome: scoredB.outcome,
      snapshots,
    });
    expect(hashA).toBe(hashB);
    expect(buildReportId(hashA)).toBe(buildReportId(hashB));

    const auditA = finalizeReportAudit({
      address,
      findings: findingsA,
      outcome: scoredA.outcome,
      outcomeReasons: scoredA.reasons,
      whyOutcome: scoredA.triggers,
      snapshots,
      generatedAt: "2026-12-17T15:00:00.000Z",
    });
    const auditB = finalizeReportAudit({
      address,
      findings: findingsB,
      outcome: scoredB.outcome,
      outcomeReasons: scoredB.reasons,
      whyOutcome: scoredB.triggers,
      snapshots,
      generatedAt: "2026-12-17T16:00:00.000Z",
    });
    expect(auditA.reportId).toBe(auditB.reportId);
    expect(auditA.audit.contentHash).toBe(auditB.audit.contentHash);
    expect(auditA.audit.rulesVersion).toBe(RULES_VERSION);
    expect(auditA.whyOutcome.length).toBeGreaterThan(0);
    expect(auditA.audit.complianceNotes?.length).toBeGreaterThan(0);
    expect(
      auditA.audit.complianceNotes?.some((n) => n.includes("NOTICE.md")),
    ).toBe(true);
  });

  it("changing a finding status changes the content hash", () => {
    const address = "40 ALTON RD, MIAMI BEACH, FL";
    const base = condoReadyBase();
    const scored = evaluateScreeningOutcome(base);
    const hashBase = buildContentHash({
      address,
      findings: base,
      outcome: scored.outcome,
      snapshots: EMPTY_SNAPSHOTS,
    });
    const altered = patch(base, "flood_zone", {
      status: "found",
      value: "Zone AE — inside Special Flood Hazard Area (SFHA)",
      severity: "watch",
    });
    const scoredAlt = evaluateScreeningOutcome(altered);
    const hashAlt = buildContentHash({
      address,
      findings: altered,
      outcome: scoredAlt.outcome,
      snapshots: EMPTY_SNAPSHOTS,
    });
    expect(hashAlt).not.toBe(hashBase);
    expect(scoredAlt.outcome).toBe("hold");
  });

  it("canonical payload includes rules version and ordered findings", () => {
    const findings = condoReadyBase();
    const scored = evaluateScreeningOutcome(findings);
    const payload = buildCanonicalPayload({
      address: "100 SE 2nd St, Miami, FL",
      findings,
      outcome: scored.outcome,
      snapshots: EMPTY_SNAPSHOTS,
    });
    expect(payload).toContain(RULES_VERSION);
    expect(payload).toContain("flood_zone");
    const parsed = JSON.parse(payload) as {
      findings: Array<{ key: string }>;
    };
    const keys = parsed.findings.map((f) => f.key);
    expect(keys).toEqual([...keys].sort());
  });
});

describe("outcome triggers", () => {
  it("lists pass_red_flag when a red_flag finding is present", () => {
    let findings = condoReadyBase();
    findings = patch(findings, "association_standing", {
      status: "found",
      value: "INACTIVE",
      severity: "red_flag",
    });
    const scored = evaluateScreeningOutcome(findings);
    expect(scored.outcome).toBe("pass");
    expect(scored.triggers.some((t) => t.ruleId === "pass_red_flag")).toBe(
      true,
    );
    expect(
      scored.triggers.some(
        (t) =>
          t.ruleId === "pass_red_flag_finding" &&
          t.findingKey === "association_standing",
      ),
    ).toBe(true);
  });

  it("soft unknowns alone force hold when gates are otherwise clear", () => {
    const findings = condoReadyBase();
    const scored = evaluateScreeningOutcome(findings);
    expect(scored.outcome).toBe("hold");
    expect(scored.triggers.some((t) => t.ruleId === "hold_soft_unknowns")).toBe(
      true,
    );
  });
});
