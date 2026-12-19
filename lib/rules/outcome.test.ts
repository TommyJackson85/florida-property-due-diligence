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

  it("holds when gates pass but soft unknowns remain", () => {
    const findings = condoReadyBase();
    // litigation / dues / insurance stay unknown from skeleton
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("hold");
    expect(result.reasons[0]?.toLowerCase()).toContain("unknown");
    expect(
      result.triggers.some((t) => t.ruleId === "hold_soft_unknowns"),
    ).toBe(true);
  });

  it("continues only when soft unknowns are resolved", () => {
    let findings = condoReadyBase();
    for (const key of [
      "stories",
      "special_assessment",
      "association_dues",
      "master_insurance",
      "litigation",
      "assessed_value",
      "last_sale",
      "evacuation_zone",
      "wind_design",
      "nearby_contamination",
      "storage_tanks",
      "wetlands",
      "sinkhole_hazard",
      "cccl_proximity",
    ]) {
      findings = patch(findings, key, {
        status: "not_found",
        value: "Not found on this screen",
        severity: "info",
      });
    }
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("continue");
    expect(result.reasons[0]).toContain(
      "No screened issues found in checked sources. Not a clearance.",
    );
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

  it("holds once on milestone watch without duplicating unknown", () => {
    let findings = condoReadyBase();
    findings = patch(findings, "milestone_inspection", {
      status: "unknown",
      severity: "watch",
      value:
        "If ≥3 habitable stories: Initial deadline was Dec 31, 2024; next 10-year cycle Dec 31, 2034 · Age basis: DOR year built 1982 (CO not verified)",
    });
    const result = evaluateScreeningOutcome(findings);
    expect(result.outcome).toBe("hold");
    const milestoneLines = result.reasons.filter((r) =>
      /milestone/i.test(r),
    );
    expect(milestoneLines).toHaveLength(1);
    expect(milestoneLines[0]).toMatch(
      /^Needs document review: Milestone inspection estimate is watch —/,
    );
    expect(milestoneLines[0]?.length).toBeLessThan(160);
    expect(result.reasons.some((r) => /remains unknown/i.test(r))).toBe(false);
  });

  it("env all-OK / all-unknown / all-watch leave outcome unchanged when soft unknowns are resolved", () => {
    let base = condoReadyBase();
    for (const key of [
      "stories",
      "special_assessment",
      "association_dues",
      "master_insurance",
      "litigation",
      "assessed_value",
      "last_sale",
      "evacuation_zone",
      "wind_design",
      "nearby_contamination",
      "storage_tanks",
      "wetlands",
      "sinkhole_hazard",
      "cccl_proximity",
    ]) {
      base = patch(base, key, {
        status: "not_found",
        value: "Not found on this screen",
        severity: "info",
      });
    }
    const envOk: Finding[] = [
      {
        key: "nearby_contamination",
        label: "Cleanup / brownfield sites",
        category: "environmental",
        status: "not_found",
        value: "No sites",
        severity: "info",
        source: "test",
        sourceUrl: "",
        retrievedAt,
      },
      {
        key: "storage_tanks",
        label: "Storage tanks / discharges",
        category: "environmental",
        status: "not_found",
        value: "No tanks",
        severity: "info",
        source: "test",
        sourceUrl: "",
        retrievedAt,
      },
      {
        key: "wetlands",
        label: "Wetlands (NWI)",
        category: "environmental",
        status: "not_found",
        value: "No wetlands",
        severity: "info",
        source: "test",
        sourceUrl: "",
        retrievedAt,
      },
      {
        key: "sinkhole_hazard",
        label: "Sinkhole / subsidence",
        category: "environmental",
        status: "not_found",
        value: "No sinkholes",
        severity: "info",
        source: "test",
        sourceUrl: "",
        retrievedAt,
      },
      {
        key: "cccl_proximity",
        label: "Coastal Construction Control Line",
        category: "environmental",
        status: "not_found",
        value: "No CCCL",
        severity: "info",
        source: "test",
        sourceUrl: "",
        retrievedAt,
      },
    ];

    const envUnknown = envOk.map((f) => ({
      ...f,
      status: "unknown" as const,
      value: "Not checked - data unavailable (timed out)",
      severity: "info" as const,
    }));

    const envWatch = envOk.map((f) => ({
      ...f,
      status: "found" as const,
      value: "Nearby feature",
      severity: "watch" as const,
    }));

    const ok = evaluateScreeningOutcome([...base, ...envOk]);
    const unknown = evaluateScreeningOutcome([...base, ...envUnknown]);
    const watch = evaluateScreeningOutcome([...base, ...envWatch]);

    expect(ok.outcome).toBe("continue");
    // Env soft unknowns force Hold (missing evidence is not clearance).
    expect(unknown.outcome).toBe("hold");
    expect(unknown.triggers.some((t) => t.ruleId === "hold_soft_unknowns")).toBe(
      true,
    );
    // Env watches are not Hold gates by themselves when status is found.
    expect(watch.outcome).toBe("continue");
  });
});
