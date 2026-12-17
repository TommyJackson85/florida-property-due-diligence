import { describe, expect, it } from "vitest";
import type { DbprCondoLookupResult } from "@/lib/providers/dbpr/condo-registry";
import type { SirsLookupResult } from "@/lib/providers/dbpr/sirs";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import {
  buildDbprCondoFinding,
  buildDbprFindings,
  buildSirsFinding,
  mergeDbprFindings,
} from "./dbpr-findings";

const retrievedAt = "2026-12-14T12:00:00.000Z";

function condoBase(
  overrides: Partial<DbprCondoLookupResult> = {},
): DbprCondoLookupResult {
  return {
    status: "unknown",
    match: null,
    ambiguous: false,
    candidatesConsidered: 0,
    regionLoaded: true,
    snapshotAsOf: "2026-12-14T00:00:00.000Z",
    source: "Florida DBPR condominium public records extract",
    sourceUrl:
      "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/",
    retrievedAt,
    ...overrides,
  };
}

function sirsBase(
  overrides: Partial<SirsLookupResult> = {},
): SirsLookupResult {
  return {
    status: "unknown",
    match: null,
    matchedBy: null,
    ambiguous: false,
    snapshotLoaded: false,
    snapshotAsOf: null,
    source: "Florida DBPR SIRS Reporting Database",
    sourceUrl:
      "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/condominiums-and-cooperatives-sirs-reporting/",
    retrievedAt,
    ...overrides,
  };
}

describe("buildDbprCondoFinding", () => {
  it("maps a found project without compliance wording", () => {
    const finding = buildDbprCondoFinding(
      condoBase({
        status: "found",
        match: {
          projectNumber: "PR1G025754",
          fileNumber: "123",
          condoName: "MURANO GRANDE AT PORTOFINO, A CONDO",
          county: "Dade",
          streetCityStateZip: "40 ALTON ROAD, MIAMI BEACH, FL 33139",
          units: 270,
          recordedDate: "01/01/2003",
          primaryStatus: "Approved",
          secondaryStatus: "Delinquent",
          managingEntityNumber: "MA00024147",
          managingEntityName: "MURANO GRANDE ASSN",
          regionFile: "Condo_MD.csv",
        },
      }),
    );

    expect(finding.key).toBe("dbpr_condo_project");
    expect(finding.status).toBe("found");
    expect(finding.value).toContain("PR1G025754");
    expect(finding.value?.toLowerCase()).not.toMatch(/non-compliant/);
    expect(finding.value).toContain("DBPR status text (not a deal approval)");
    expect(finding.matchConfidence).toBe("medium");
    expect(finding.matchMethod?.toLowerCase()).toContain("street");
  });

  it("uses not found in the DBPR condominium extract wording", () => {
    const finding = buildDbprCondoFinding(condoBase({ status: "not_found" }));
    expect(finding.status).toBe("not_found");
    expect(finding.value?.toLowerCase()).toContain("not found in the dbpr");
    expect(finding.value?.toLowerCase()).not.toMatch(/non-compliant/);
  });
});

describe("buildSirsFinding", () => {
  it("says not found in the DBPR database — never non-compliant", () => {
    const finding = buildSirsFinding(
      sirsBase({ status: "not_found", snapshotLoaded: true }),
    );
    expect(finding.status).toBe("not_found");
    expect(finding.value).toBe("Not found in the DBPR database");
    expect(finding.value?.toLowerCase()).not.toMatch(/non-compliant/);
  });

  it("keeps empty snapshots as unknown", () => {
    const finding = buildSirsFinding(sirsBase({ status: "unknown" }));
    expect(finding.status).toBe("unknown");
    expect(finding.value?.toLowerCase()).toContain("snapshot");
  });
});

describe("mergeDbprFindings", () => {
  it("replaces skeleton sirs and adds dbpr condo project", () => {
    const base = buildSkeletonFindings(retrievedAt);
    const dbpr = buildDbprFindings(
      condoBase({ status: "not_found" }),
      sirsBase({ status: "not_found", snapshotLoaded: true }),
    );
    const merged = mergeDbprFindings(base, dbpr);

    expect(merged.find((f) => f.key === "sirs_filing")?.status).toBe(
      "not_found",
    );
    expect(merged.find((f) => f.key === "dbpr_condo_project")?.status).toBe(
      "not_found",
    );
  });
});
