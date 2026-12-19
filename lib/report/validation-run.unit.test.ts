import { describe, expect, it } from "vitest";
import { VALIDATION_CASES } from "@/lib/report/validation-cases";
import {
  formatValidationMarkdown,
  type ValidationRunReport,
} from "@/lib/report/validation-run";

describe("formatValidationMarkdown", () => {
  it("renders a compact table for a synthetic run", () => {
    const report: ValidationRunReport = {
      ranAt: "2026-12-15T12:00:00.000Z",
      caseCount: 1,
      passedCount: 1,
      failedCount: 0,
      results: [
        {
          id: "demo",
          label: "Demo case",
          address: "40 Alton Road, Miami Beach, FL",
          ok: true,
          error: null,
          matchedAddress: "40 ALTON RD, MIAMI BEACH, FL, 33139",
          outcome: "hold",
          outcomeReasons: ["Needs document review: flood watch"],
          checklistCount: 3,
          warnings: [],
          findings: [],
          passed: true,
          failures: [],
          elapsedMs: 100,
        },
      ],
    };

    const md = formatValidationMarkdown(report);
    expect(md).toContain("1/1");
    expect(md).toContain("Demo case");
    expect(md).toContain("None.");
  });

  it("ships a curated Florida + out-of-state case list", () => {
    expect(VALIDATION_CASES.length).toBeGreaterThanOrEqual(5);
    expect(VALIDATION_CASES.some((c) => c.expect.ok === false)).toBe(true);
    expect(
      VALIDATION_CASES.some((c) => c.id === "murano-grande-miami-beach"),
    ).toBe(true);
  });
});
