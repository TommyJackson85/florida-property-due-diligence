import { describe, expect, it } from "vitest";
import type { Finding } from "@/lib/types/report";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import { evaluateScreeningOutcome } from "./outcome";

const retrievedAt = "2026-12-14T12:00:00.000Z";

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

describe("evaluateScreeningOutcome", () => {
  it("passes on red_flag findings", () => {
    let findings = condoReadyBase();
    findings = patch(findings, "association_standing", {
      status: "found",
      value: "EXAMPLE ASSOCIATION — INACTIVE",
      severity: "red_flag",
    });
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("pass");
    expect(result.reasons[0]?.toLowerCase()).toContain("red-flag");
  });

  it("holds on SFHA watch flood even when identity is known", () => {
    let findings = condoReadyBase();
    findings = patch(findings, "flood_zone", {
      status: "found",
      value: "Zone AE — inside Special Flood Hazard Area (SFHA)",
      severity: "watch",
    });
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("hold");
    expect(result.reasons.some((r) => /flood/i.test(r))).toBe(true);
  });

  it("holds when flood zone is unknown", () => {
    const findings = buildSkeletonFindings(retrievedAt);
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("hold");
    expect(result.reasons.some((r) => /flood zone/i.test(r))).toBe(true);
  });

  it("continues when gates pass and only soft unknowns remain", () => {
    const findings = condoReadyBase();
    // litigation / dues / insurance stay unknown from skeleton
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("continue");
    expect(result.reasons[0]?.toLowerCase()).toContain("continue");
    expect(
      result.reasons.some((r) => /still request documents/i.test(r)),
    ).toBe(true);
  });

  it("holds when condo standing is not found", () => {
    let findings = condoReadyBase();
    findings = patch(findings, "association_standing", {
      status: "not_found",
      value: "Not found among active nonprofit corporations",
      severity: "watch",
    });
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("hold");
    expect(result.reasons.some((r) => /standing/i.test(r))).toBe(true);
  });
});
