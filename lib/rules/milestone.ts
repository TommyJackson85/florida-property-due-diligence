/**
 * Pure milestone-inspection due-date estimate (s. 553.899, F.S.).
 *
 * Age uses a public-record proxy (year built and/or DBPR declaration year) —
 * not a verified certificate of occupancy. Story count is usually unknown in
 * statewide extracts, so most estimates stay conditional / unknown.
 * This module never asserts that an inspection was or was not performed.
 */

import type { Finding, FindingSeverity, FindingStatus } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";
import { mergeFinding } from "@/lib/rules/merge-finding";

export const MILESTONE_SOURCE = "Fla. Stat. §553.899 (milestone inspections)";
export const MILESTONE_SOURCE_URL =
  "https://www.flsenate.gov/Laws/Statutes/2026/0553.899";

/** Year the building reaches the age threshold (yearBuilt + years). */
export function ageThresholdYear(
  occupancyYear: number,
  thresholdYears: 25 | 30,
): number {
  return occupancyYear + thresholdYears;
}

/**
 * Initial milestone deadline year under the statewide 30-year rule,
 * including the 2022–2025 transition windows in §553.899(3)(a).
 *
 * With year-only occupancy data, a building that "reaches 30" in calendar
 * year 2022 is ambiguous vs the July 1, 2022 cutover — callers should surface
 * that caveat when `ambiguous2022` is true.
 */
export function initialDeadlineYear30(occupancyYear: number): {
  deadlineYear: number;
  ambiguous2022: boolean;
  reaches30Year: number;
} {
  const reaches30Year = ageThresholdYear(occupancyYear, 30);
  if (reaches30Year <= 2021) {
    return { deadlineYear: 2024, ambiguous2022: false, reaches30Year };
  }
  if (reaches30Year === 2022) {
    // Before July 1, 2022 → 2024; on/after July 1, 2022 and before end of 2024 → 2025.
    return { deadlineYear: 2025, ambiguous2022: true, reaches30Year };
  }
  if (reaches30Year === 2023 || reaches30Year === 2024) {
    return { deadlineYear: 2025, ambiguous2022: false, reaches30Year };
  }
  return {
    deadlineYear: reaches30Year,
    ambiguous2022: false,
    reaches30Year,
  };
}

/** Parallel 25-year local-option deadline year (same transition shape). */
export function initialDeadlineYear25(occupancyYear: number): {
  deadlineYear: number;
  ambiguous2022: boolean;
  reaches25Year: number;
} {
  const reaches25Year = ageThresholdYear(occupancyYear, 25);
  if (reaches25Year <= 2021) {
    return { deadlineYear: 2024, ambiguous2022: false, reaches25Year };
  }
  if (reaches25Year === 2022) {
    return { deadlineYear: 2025, ambiguous2022: true, reaches25Year };
  }
  if (reaches25Year === 2023 || reaches25Year === 2024) {
    return { deadlineYear: 2025, ambiguous2022: false, reaches25Year };
  }
  return {
    deadlineYear: reaches25Year,
    ambiguous2022: false,
    reaches25Year,
  };
}

/**
 * Next 10-year cycle deadline on or after `asOfYear`, starting from the
 * initial statutory deadline year. Does not verify whether an inspection
 * occurred; it only projects the calendar cadence in the statute.
 */
export function nextCycleDeadlineYear(
  initialDeadlineYear: number,
  asOfYear: number,
): number {
  if (asOfYear <= initialDeadlineYear) return initialDeadlineYear;
  const yearsPast = asOfYear - initialDeadlineYear;
  const cycles = Math.ceil(yearsPast / 10);
  return initialDeadlineYear + cycles * 10;
}

export type MilestoneAgeBasis = {
  year: number;
  label: string;
};

/**
 * Prefer the earlier of year-built and declaration-recorded year when both
 * exist (conservative age for screening). Either alone is still a proxy for CO.
 */
export function pickOccupancyYearProxy(input: {
  yearBuilt: number | null;
  declarationYear: number | null;
}): MilestoneAgeBasis | null {
  const candidates: MilestoneAgeBasis[] = [];
  if (input.yearBuilt != null && input.yearBuilt >= 1800 && input.yearBuilt <= 2100) {
    candidates.push({
      year: input.yearBuilt,
      label: `DOR year built ${input.yearBuilt}`,
    });
  }
  if (
    input.declarationYear != null &&
    input.declarationYear >= 1800 &&
    input.declarationYear <= 2100
  ) {
    candidates.push({
      year: input.declarationYear,
      label: `DBPR declaration recorded ${input.declarationYear}`,
    });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.year - b.year);
  if (candidates.length === 1) return candidates[0];
  return {
    year: candidates[0].year,
    label: `earlier of ${candidates.map((c) => c.label).join(" and ")}`,
  };
}

export function parseDeclarationYear(
  recordedDate: string | null | undefined,
): number | null {
  if (!recordedDate) return null;
  const m = recordedDate.trim().match(/(\d{4})/);
  if (!m) return null;
  const y = Number.parseInt(m[1], 10);
  return y >= 1800 && y <= 2100 ? y : null;
}

export type MilestoneEstimateInput = {
  yearBuilt: number | null;
  declarationYear: number | null;
  /** true/false when known; null when stories are unknown in public extracts. */
  storiesAtLeastThree: boolean | null;
  /** Condo/coop ownership hint from DOR use or DBPR match. */
  isCondoOrCoop: boolean | null;
  asOf?: Date;
  source?: string;
  sourceUrl?: string;
  retrievedAt?: string;
};

export type MilestoneEstimate = {
  status: FindingStatus;
  severity: FindingSeverity;
  value: string;
  occupancyYear: number | null;
  initialDeadlineYear30: number | null;
  nextDeadlineYear30: number | null;
};

export function estimateMilestoneInspection(
  input: MilestoneEstimateInput,
): MilestoneEstimate {
  const asOf = input.asOf ?? new Date();
  const asOfYear = asOf.getUTCFullYear();
  const basis = pickOccupancyYearProxy({
    yearBuilt: input.yearBuilt,
    declarationYear: input.declarationYear,
  });

  if (!basis) {
    return {
      status: "unknown",
      severity: "info",
      value:
        "No year-built or declaration year available to Estimate a milestone due date — certificate of occupancy not in this dataset",
      occupancyYear: null,
      initialDeadlineYear30: null,
      nextDeadlineYear30: null,
    };
  }

  if (input.isCondoOrCoop === false) {
    return {
      status: "unknown",
      severity: "info",
      value:
        "Milestone inspections under §553.899 apply to residential condominium and cooperative buildings — this parcel is not flagged as condo/coop in the sources used here",
      occupancyYear: basis.year,
      initialDeadlineYear30: null,
      nextDeadlineYear30: null,
    };
  }

  const d30 = initialDeadlineYear30(basis.year);
  const d25 = initialDeadlineYear25(basis.year);
  const next30 = nextCycleDeadlineYear(d30.deadlineYear, asOfYear);
  const pastInitial = asOfYear > d30.deadlineYear;

  /** Compact caveats — keep Finding.value scannable (not a statute dump). */
  const caveats: string[] = [
    `Age basis: ${basis.label} (CO not verified)`,
    `Estimate: statewide 30-year rule (local 25-year option: Dec 31, ${d25.deadlineYear})`,
  ];
  if (d30.ambiguous2022) {
    caveats.push(
      "Estimate: age 30 in 2022: Dec 31, 2024 if CO before Jul 1, 2022, else Dec 31, 2025",
    );
  }
  caveats.push("Does not say whether an inspection was performed");

  let headline: string;
  let severity: FindingSeverity = "info";

  if (input.storiesAtLeastThree === false) {
    return {
      status: "not_found",
      severity: "info",
      value: [
        "Under three habitable stories — §553.899 milestone inspection generally would not apply",
        ...caveats,
      ].join(" · "),
      occupancyYear: basis.year,
      initialDeadlineYear30: d30.deadlineYear,
      nextDeadlineYear30: next30,
    };
  }

  if (pastInitial) {
    headline = `Estimate: initial calendar date was Dec 31, ${d30.deadlineYear}; next 10-year cycle Dec 31, ${next30} (CO not verified)`;
    severity = "watch";
  } else if (next30 === asOfYear) {
    headline = `Estimate: statutory calendar date Dec 31, ${next30} under the statewide 30-year rule (CO not verified; not a determination that an inspection is due or done)`;
    severity = "watch";
  } else {
    headline = `Estimate: statutory calendar date Dec 31, ${next30} under the statewide 30-year rule (CO not verified; not a determination that an inspection is due or done)`;
    severity = "info";
  }

  if (input.storiesAtLeastThree == null) {
    return {
      status: "unknown",
      severity,
      value: [
        `If ≥3 habitable stories: ${headline}`,
        "Confirm story count with seller / building docs",
        ...caveats,
      ].join(" · "),
      occupancyYear: basis.year,
      initialDeadlineYear30: d30.deadlineYear,
      nextDeadlineYear30: next30,
    };
  }

  // storiesAtLeastThree === true
  return {
    status: "found",
    severity,
    value: [headline, ...caveats].join(" · "),
    occupancyYear: basis.year,
    initialDeadlineYear30: d30.deadlineYear,
    nextDeadlineYear30: next30,
  };
}

export function buildMilestoneFinding(
  input: MilestoneEstimateInput,
): Finding {
  const estimate = estimateMilestoneInspection(input);
  const confidence =
    estimate.status === "found"
      ? ("medium" as const)
      : estimate.status === "unknown"
        ? ("medium" as const)
        : ("high" as const);
  return withEvidence(
    {
      key: "milestone_inspection",
      label: "Milestone inspection estimate",
      category: "structure",
      status: estimate.status,
      value: estimate.value,
      severity: estimate.severity,
      source: input.source ?? MILESTONE_SOURCE,
      sourceUrl: input.sourceUrl ?? MILESTONE_SOURCE_URL,
      retrievedAt: input.retrievedAt ?? new Date().toISOString(),
    },
    {
      matchMethod:
        "statewide s.553.899 estimate from occupancy-year proxy + story gate",
      matchConfidence: confidence,
    },
  );
}

export function mergeMilestoneFinding(
  base: Finding[],
  milestone: Finding,
): Finding[] {
  return mergeFinding(base, milestone);
}
