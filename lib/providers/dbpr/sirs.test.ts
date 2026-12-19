import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  clearSirsSnapshotCache,
  lookupSirsFiling,
} from "./sirs";

function writeFixtureRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "dbpr-sirs-"));
  const sirsDir = path.join(root, "data", "dbpr", "sirs");
  mkdirSync(sirsDir, { recursive: true });
  writeFileSync(
    path.join(sirsDir, "pre_july_2025.json"),
    JSON.stringify({
      listPeriod: "pre_july_2025",
      retrievedAt: "2026-12-01T00:00:00.000Z",
      rows: [
        {
          projectNumber: "PR1G025754",
          associationName: "MURANO GRANDE AT PORTOFINO CONDO ASSN INC",
          projectName: "MURANO GRANDE AT PORTOFINO, A CONDO",
          city: "MIAMI BEACH",
          county: "Dade",
          completedDate: "2024-11-15",
          floors: 37,
          constructionYear: 2003,
        },
        {
          projectNumber: null,
          associationName: "SHORES OF LONG BAYOU IV CONDO ASSN INC",
          projectName: "SHORES OF LONG BAYOU IV",
          city: "ST PETERSBURG",
          county: "Pinellas",
          completedDate: "2024-06-01",
          floors: 4,
          constructionYear: 1980,
        },
        // Duplicate association row (different projectName) — must not
        // look like two distinct winners for the ambiguity check.
        {
          projectNumber: null,
          associationName: "SHORES OF LONG BAYOU IV CONDO ASSN INC",
          projectName: "SHORES OF LONG BAYOU PHASE IV",
          city: "SAINT PETERSBURG",
          county: "Pinellas",
          completedDate: "2024-06-01",
          floors: 4,
          constructionYear: 1980,
        },
      ],
    }),
  );
  writeFileSync(
    path.join(sirsDir, "july_2025_onward.json"),
    JSON.stringify({
      listPeriod: "july_2025_onward",
      retrievedAt: "2026-12-01T00:00:00.000Z",
      rows: [
        {
          projectNumber: null,
          associationName: "BYRON MARINA CONDOMINIUM ASSOCIATION INC",
          city: "MIAMI BEACH",
          county: "Dade",
          completedDate: null,
          floors: null,
          constructionYear: null,
        },
      ],
    }),
  );
  writeFileSync(
    path.join(sirsDir, "meta.json"),
    JSON.stringify({
      retrievedAt: "2026-12-01T00:00:00.000Z",
    }),
  );
  return root;
}

afterEach(() => {
  clearSirsSnapshotCache();
});

function writeEmptyRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "dbpr-sirs-empty-"));
  const sirsDir = path.join(root, "data", "dbpr", "sirs");
  mkdirSync(sirsDir, { recursive: true });
  writeFileSync(
    path.join(sirsDir, "pre_july_2025.json"),
    JSON.stringify({ listPeriod: "pre_july_2025", retrievedAt: null, rows: [] }),
  );
  writeFileSync(
    path.join(sirsDir, "july_2025_onward.json"),
    JSON.stringify({
      listPeriod: "july_2025_onward",
      retrievedAt: null,
      rows: [],
    }),
  );
  return root;
}

describe("lookupSirsFiling", () => {
  it("returns unknown when SIRS snapshots are empty", async () => {
    const root = writeEmptyRoot();
    const result = await lookupSirsFiling(
      {
        projectNumber: "PR1G025754",
        associationName: "MURANO GRANDE",
      },
      root,
    );
    expect(result.snapshotLoaded).toBe(false);
    expect(result.status).toBe("unknown");
  });

  it("matches Byron Marina from a fixture snapshot", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      {
        associationName: "BYRON MARINA ASSN INC",
        city: "Miami Beach",
        county: "Miami-Dade",
      },
      root,
    );
    expect(result.snapshotLoaded).toBe(true);
    expect(result.status).toBe("found");
    expect(result.match?.associationName.toUpperCase()).toContain("BYRON MARINA");
  });

  it("matches by project number from a fixture snapshot", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      { projectNumber: "PR1G025754" },
      root,
    );
    expect(result.status).toBe("found");
    expect(result.match?.completedDate).toBe("2024-11-15");
    expect(result.match?.listPeriod).toBe("pre_july_2025");
  });

  it("matches July 2025+ rows by association name and city", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      {
        associationName: "Byron Marina Condominium Association",
        city: "Miami Beach",
        county: "Dade",
      },
      root,
    );
    expect(result.status).toBe("found");
    expect(result.match?.listPeriod).toBe("july_2025_onward");
  });

  it("returns not_found when snapshot is loaded and nothing matches", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      {
        projectNumber: "PR999999999",
        associationName: "Completely Unrelated Towers Association Inc",
        city: "Orlando",
        county: "Orange",
      },
      root,
    );
    expect(result.status).toBe("not_found");
  });

  it("does not match Long Bayou VI against Long Bayou IV", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      {
        associationName: "SHORES OF LONG BAYOU VI CONDO ASSN INC",
        city: "Saint Petersburg",
        county: "Pinellas",
      },
      root,
    );
    expect(result.status).toBe("not_found");
  });

  it("matches Long Bayou IV and collapses duplicate association rows", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      {
        associationName: "SHORES OF LONG BAYOU IV CONDO ASSN INC",
        city: "St. Petersburg",
        county: "Pinellas",
      },
      root,
    );
    expect(result.status).toBe("found");
    expect(result.ambiguous).toBeFalsy();
    expect(result.match?.associationName).toContain("IV");
  });

  it("matches via alternateNames when managing entity lacks the phase", async () => {
    const root = writeFixtureRoot();
    const result = await lookupSirsFiling(
      {
        associationName: "SHORES OF LONG BAYOU CONDO ASSN INC",
        alternateNames: ["SHORES OF LONG BAYOU IV, A CONDO"],
        city: "Saint Petersburg",
        county: "Pinellas",
      },
      root,
    );
    expect(result.status).toBe("found");
    expect(result.match?.associationName).toContain("IV");
  });
});
