import { describe, expect, it } from "vitest";
import type { SunbizLookupResult } from "@/lib/providers/sunbiz/standing";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import {
  buildSunbizStandingFinding,
  mergeSunbizFinding,
} from "./sunbiz-findings";

const retrievedAt = "2026-12-14T12:00:00.000Z";
const now = new Date("2026-12-14T12:00:00.000Z");

function base(
  overrides: Partial<SunbizLookupResult> = {},
): SunbizLookupResult {
  return {
    status: "unknown",
    match: null,
    matchScore: null,
    ambiguous: false,
    snapshotLoaded: true,
    snapshotAsOf: "2026-10-06",
    queryName: "BYRON MARINA ASSN INC",
    source:
      "Florida Division of Corporations (Sunbiz) quarterly nonprofit corporate data",
    sourceUrl: "https://search.sunbiz.org/",
    retrievedAt,
    ...overrides,
  };
}

describe("buildSunbizStandingFinding", () => {
  it("maps an active entity with recent annual report", () => {
    const finding = buildSunbizStandingFinding(
      base({
        status: "found",
        matchScore: 1,
        match: {
          documentNumber: "752835",
          entityName: "BYRON MARINA ASSOCIATION, INC.",
          status: "ACTIVE",
          filingType: "DOMNP",
          fileDate: "1980-06-06",
          lastTransactionDate: "2014-01-14",
          annualReports: [
            { year: 2026, filed: "2026-04-18" },
            { year: 2025, filed: "2025-04-02" },
          ],
        },
      }),
      now,
    );

    expect(finding.key).toBe("association_standing");
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("info");
    expect(finding.value).toContain("ACTIVE");
    expect(finding.value).toContain("752835");
    expect(finding.value).toContain("2026");
    expect(finding.sourceUrl).toContain("752835");
    expect(finding.matchConfidence).toBe("high");
  });

  it("flags inactive standing as red_flag", () => {
    const finding = buildSunbizStandingFinding(
      base({
        status: "found",
        matchScore: 0.99,
        match: {
          documentNumber: "N99999999999",
          entityName: "EXAMPLE ASSOCIATION, INC.",
          status: "INACTIVE",
          filingType: "DOMNP",
          fileDate: "2001-01-01",
          lastTransactionDate: null,
          annualReports: [{ year: 2020, filed: "2020-01-01" }],
        },
      }),
      now,
    );
    expect(finding.severity).toBe("red_flag");
  });

  it("uses watch severity for stale annual reports", () => {
    const finding = buildSunbizStandingFinding(
      base({
        status: "found",
        matchScore: 0.9,
        match: {
          documentNumber: "N111",
          entityName: "STALE ASSOCIATION, INC.",
          status: "ACTIVE",
          filingType: "DOMNP",
          fileDate: null,
          lastTransactionDate: null,
          annualReports: [{ year: 2023, filed: "2023-03-01" }],
        },
      }),
      now,
    );
    expect(finding.severity).toBe("watch");
    expect(finding.matchConfidence).toBe("medium");
  });

  it("explains active-only not_found without compliance wording", () => {
    const finding = buildSunbizStandingFinding(
      base({
        status: "not_found",
        queryName: "EXAMPLE ASSN INC",
        snapshotAsOf: "2026-10-06",
      }),
      now,
    );
    expect(finding.status).toBe("not_found");
    expect(finding.severity).toBe("watch");
    expect(finding.value?.toLowerCase()).toContain("not found among active");
    expect(finding.value?.toLowerCase()).toContain("for-profit");
    expect(finding.value?.toLowerCase()).not.toMatch(/non-compliant|compliant/);
    expect(finding.links?.[0]?.url).toContain("search.sunbiz.org");
  });

  it("stays unknown when snapshot is missing", () => {
    const finding = buildSunbizStandingFinding(
      base({ snapshotLoaded: false, status: "unknown" }),
      now,
    );
    expect(finding.status).toBe("unknown");
    expect(finding.value?.toLowerCase()).toContain("snapshot not loaded");
  });
});

describe("mergeSunbizFinding", () => {
  it("replaces the skeleton association_standing key", () => {
    const skeleton = buildSkeletonFindings(retrievedAt);
    const sunbiz = buildSunbizStandingFinding(
      base({
        status: "found",
        matchScore: 1,
        match: {
          documentNumber: "752835",
          entityName: "BYRON MARINA ASSOCIATION, INC.",
          status: "ACTIVE",
          filingType: "DOMNP",
          fileDate: "1980-06-06",
          lastTransactionDate: null,
          annualReports: [{ year: 2026, filed: "2026-04-18" }],
        },
      }),
      now,
    );
    const merged = mergeSunbizFinding(skeleton, sunbiz);
    const standing = merged.find((f) => f.key === "association_standing");
    expect(standing?.status).toBe("found");
    expect(standing?.value).toContain("BYRON MARINA");
  });
});
