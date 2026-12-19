import { describe, expect, it } from "vitest";
import {
  buildMilestoneFinding,
  estimateMilestoneInspection,
  initialDeadlineYear30,
  nextCycleDeadlineYear,
  parseDeclarationYear,
  pickOccupancyYearProxy,
} from "./milestone";

describe("initialDeadlineYear30", () => {
  it("maps pre-2022 age-30 buildings to the 2024 transition deadline", () => {
    // Built 1990 → age 30 in 2020
    expect(initialDeadlineYear30(1990).deadlineYear).toBe(2024);
    expect(initialDeadlineYear30(1991).deadlineYear).toBe(2024);
  });

  it("maps 2023/2024 age-30 years to the 2025 transition deadline", () => {
    expect(initialDeadlineYear30(1993).deadlineYear).toBe(2025); // 30 in 2023
    expect(initialDeadlineYear30(1994).deadlineYear).toBe(2025); // 30 in 2024
  });

  it("flags 2022 age-30 as ambiguous and defaults deadline to 2025", () => {
    const r = initialDeadlineYear30(1992);
    expect(r.reaches30Year).toBe(2022);
    expect(r.ambiguous2022).toBe(true);
    expect(r.deadlineYear).toBe(2025);
  });

  it("uses Dec 31 of the age-30 year once past the transition window", () => {
    expect(initialDeadlineYear30(1996).deadlineYear).toBe(2026);
    expect(initialDeadlineYear30(2000).deadlineYear).toBe(2030);
  });
});

describe("nextCycleDeadlineYear", () => {
  it("returns the initial year when as-of is on or before it", () => {
    expect(nextCycleDeadlineYear(2024, 2024)).toBe(2024);
    expect(nextCycleDeadlineYear(2024, 2020)).toBe(2024);
  });

  it("steps forward in 10-year increments after the initial deadline", () => {
    expect(nextCycleDeadlineYear(2024, 2025)).toBe(2034);
    expect(nextCycleDeadlineYear(2024, 2034)).toBe(2034);
    expect(nextCycleDeadlineYear(2024, 2035)).toBe(2044);
  });
});

describe("pickOccupancyYearProxy", () => {
  it("prefers the earlier of year built and declaration year", () => {
    const basis = pickOccupancyYearProxy({
      yearBuilt: 1985,
      declarationYear: 1982,
    });
    expect(basis?.year).toBe(1982);
    expect(basis?.label).toMatch(/earlier of/i);
  });
});

describe("parseDeclarationYear", () => {
  it("parses MM/DD/YYYY recorded dates", () => {
    expect(parseDeclarationYear("06/14/1982")).toBe(1982);
  });
});

describe("estimateMilestoneInspection", () => {
  const asOf = new Date("2026-12-14T12:00:00.000Z");

  it("stays unknown when stories are unknown, with a conditional due date", () => {
    const est = estimateMilestoneInspection({
      yearBuilt: 1982,
      declarationYear: null,
      storiesAtLeastThree: null,
      isCondoOrCoop: true,
      asOf,
    });
    expect(est.status).toBe("unknown");
    expect(est.severity).toBe("watch");
    expect(est.initialDeadlineYear30).toBe(2024);
    expect(est.nextDeadlineYear30).toBe(2034);
    expect(est.value.toLowerCase()).toContain("if ≥3 habitable stories");
    expect(est.value.toLowerCase()).toContain("dec 31, 2034");
    expect(est.value.toLowerCase()).not.toMatch(/\b(non-compliant|you should)\b/);
    expect(est.value.toLowerCase()).toContain("does not say whether");
    // Scannable: no multi-sentence statute dump joined by em dashes.
    expect(est.value.split(" — ").length).toBe(1);
    expect(est.value.toLowerCase()).toContain("estimate");
    expect(est.value).toMatch(/Estimate:.*Dec 31, 2034/);
    expect(est.value).toMatch(/Estimate:.*local 25-year option: Dec 31,/);
    expect(est.value.length).toBeLessThan(480);
  });

  it("marks found when stories are known >= 3", () => {
    const est = estimateMilestoneInspection({
      yearBuilt: 2000,
      declarationYear: null,
      storiesAtLeastThree: true,
      isCondoOrCoop: true,
      asOf,
    });
    expect(est.status).toBe("found");
    expect(est.nextDeadlineYear30).toBe(2030);
    expect(est.value).toContain("Dec 31, 2030");
    expect(est.value.toLowerCase()).toContain("estimate");
    expect(est.value).toMatch(/^Estimate:.*Dec 31, 2030/);
    expect(est.value).toMatch(/Estimate:.*local 25-year option: Dec 31,/);
    expect(est.value.toLowerCase()).toContain("co not verified");
  });

  it("does not invent a clear inspection result", () => {
    const finding = buildMilestoneFinding({
      yearBuilt: 1975,
      declarationYear: null,
      storiesAtLeastThree: null,
      isCondoOrCoop: true,
      asOf,
      retrievedAt: "2026-12-14T12:00:00.000Z",
    });
    expect(finding.key).toBe("milestone_inspection");
    const lower = finding.value?.toLowerCase() ?? "";
    expect(lower).toContain("does not say whether");
    expect(lower).not.toMatch(/\byou should\b/);
    expect(lower).not.toMatch(/\bnon-compliant\b/);
    expect(lower).not.toMatch(
      /\b(the inspection (was|has been) (completed|performed|filed)|inspection (completed|filed) on)\b/,
    );
  });

  it("returns unknown when no age basis exists", () => {
    const est = estimateMilestoneInspection({
      yearBuilt: null,
      declarationYear: null,
      storiesAtLeastThree: null,
      isCondoOrCoop: true,
      asOf,
    });
    expect(est.status).toBe("unknown");
    expect(est.value.toLowerCase()).toContain("certificate of occupancy");
  });
});
