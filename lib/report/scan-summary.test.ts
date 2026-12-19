import { describe, expect, it } from "vitest";
import type { Finding, Report } from "@/lib/types/report";
import {
  buildScanSummary,
  classifyOutcomeReason,
  isAttentionFinding,
  shortenOutcomeReason,
} from "./scan-summary";

function finding(partial: Partial<Finding> & Pick<Finding, "key">): Finding {
  return {
    label: partial.label ?? partial.key,
    category: partial.category ?? "structure",
    status: partial.status ?? "unknown",
    value: partial.value ?? null,
    severity: partial.severity ?? "info",
    source: "test",
    sourceUrl: "https://example.com",
    retrievedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("shortenOutcomeReason", () => {
  it("strips long parenthetical detail after the gate phrase", () => {
    const long =
      "Needs document review: Milestone inspection status is watch (If the building is three or more habitable stories: Under the statewide 30-year rule…)";
    expect(shortenOutcomeReason(long)).toBe(
      "Needs document review: Milestone inspection status is watch",
    );
  });

  it("leaves short reasons intact", () => {
    expect(
      shortenOutcomeReason(
        "Needs document review: association Sunbiz standing is not_found",
      ),
    ).toBe("Needs document review: association Sunbiz standing is not_found");
  });
});

describe("isAttentionFinding", () => {
  it("flags watches and material not_found keys", () => {
    expect(
      isAttentionFinding(finding({ key: "flood_zone", severity: "watch", status: "found" })),
    ).toBe(true);
    expect(
      isAttentionFinding(
        finding({ key: "sirs_filing", status: "not_found", severity: "watch" }),
      ),
    ).toBe(true);
    expect(
      isAttentionFinding(
        finding({ key: "year_built", status: "not_found", severity: "info" }),
      ),
    ).toBe(false);
  });

  it("flags low-confidence matches that need confirmation", () => {
    expect(
      isAttentionFinding(
        finding({
          key: "special_assessment",
          status: "unknown",
          severity: "info",
          matchConfidence: "low",
          matchMethod: "document-request assist only",
        }),
      ),
    ).toBe(true);
    expect(
      isAttentionFinding(
        finding({
          key: "year_built",
          status: "found",
          severity: "info",
          matchConfidence: "high",
        }),
      ),
    ).toBe(false);
  });
});

describe("classifyOutcomeReason", () => {
  it("separates soft doc lines from Hold gates", () => {
    expect(classifyOutcomeReason("Needs document review: flood watch")).toBe(
      "primary",
    );
    expect(
      classifyOutcomeReason("Also request docs for soft unknowns: Stories"),
    ).toBe("soft");
    expect(
      classifyOutcomeReason(
        "Screening only — Needs document review means investigate / request documents, not a final underwriting decision",
      ),
    ).toBe("soft");
  });
});

describe("buildScanSummary", () => {
  it("counts signals and shortens reasons", () => {
    const report: Report = {
      address: "40 Alton Rd",
      outcome: "hold",
      outcomeReasons: [
        "Needs document review: FEMA flood zone is watch (Zone AE — inside Special Flood Hazard Area)",
        "Also request docs for soft unknowns: Stories",
        "Screening only — Needs document review means investigate / request documents, not a final underwriting decision",
      ],
      whyOutcome: [
        {
          ruleId: "hold_flood_severity",
          findingKey: "flood_zone",
          findingLabel: "FEMA flood zone",
          detail: "FEMA flood zone is watch",
        },
      ],
      reportId: "scr_test_scan",
      audit: {
        rulesVersion: "1.0.0",
        snapshots: { dbprCondo: null, dbprSirs: null, sunbiz: null },
        contentHash: "0".repeat(64),
        generatedAt: "2026-12-16T00:00:00.000Z",
      },
      checklist: [{ id: "a", label: "Doc A" }],
      findings: [
        finding({
          key: "flood_zone",
          severity: "watch",
          status: "found",
          category: "flood",
        }),
        finding({
          key: "litigation",
          severity: "watch",
          status: "unknown",
          category: "litigation",
        }),
        finding({
          key: "year_built",
          status: "unknown",
          severity: "info",
          category: "structure",
        }),
        finding({
          key: "special_assessment",
          status: "unknown",
          severity: "info",
          category: "financial",
          matchConfidence: "low",
          matchMethod: "document-request assist only",
          value: "Request seller docs — not a filed match",
        }),
      ],
    };

    const summary = buildScanSummary(report);
    expect(summary.primaryReasons).toEqual([
      "Needs document review: FEMA flood zone is watch",
    ]);
    expect(summary.softReasons[0]).toContain("Also request docs");
    expect(summary.watchCount).toBe(2);
    expect(summary.unknownCount).toBe(3);
    expect(summary.lowConfidenceCount).toBe(1);
    expect(summary.checklistCount).toBe(1);
    expect(summary.attention).toHaveLength(3);
    expect(
      summary.attention.some((f) => f.key === "special_assessment"),
    ).toBe(true);
  });
});
