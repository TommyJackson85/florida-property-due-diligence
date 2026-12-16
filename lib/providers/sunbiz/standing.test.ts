import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  clearSunbizSnapshotCache,
  lookupSunbizStanding,
} from "./standing";

function writeFixtureRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "sunbiz-"));
  const dir = path.join(root, "data", "sunbiz");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, "entities.json"),
    JSON.stringify({
      retrievedAt: "2026-12-14T00:00:00.000Z",
      quarterlyAsOf: "2026-10-06",
      entities: [
        {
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
        {
          documentNumber: "N03000000735",
          entityName:
            "MURANO GRANDE AT PORTOFINO CONDOMINIUM ASSOCIATION, INC.",
          status: "ACTIVE",
          filingType: "DOMNP",
          fileDate: "2003-01-29",
          lastTransactionDate: null,
          annualReports: [{ year: 2026, filed: "2026-02-04" }],
        },
      ],
    }),
  );
  writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({
      retrievedAt: "2026-12-14T00:00:00.000Z",
      quarterlyAsOf: "2026-10-06",
      entityCount: 2,
    }),
  );
  return root;
}

afterEach(() => {
  clearSunbizSnapshotCache();
});

describe("lookupSunbizStanding", () => {
  it("matches DBPR-style ASSN abbreviation to ASSOCIATION", () => {
    const root = writeFixtureRoot();
    const result = lookupSunbizStanding({
      entityName: "BYRON MARINA ASSN INC",
      cwd: root,
    });
    expect(result.status).toBe("found");
    expect(result.match?.documentNumber).toBe("752835");
    expect(result.match?.status).toBe("ACTIVE");
  });

  it("matches ASSOC abbreviation used in DBPR extracts", () => {
    const root = writeFixtureRoot();
    const result = lookupSunbizStanding({
      entityName: "MURANO GRANDE AT PORTOFINO CONDO ASSOC.,INC.",
      cwd: root,
    });
    expect(result.status).toBe("found");
    expect(result.match?.documentNumber).toBe("N03000000735");
  });

  it("matches ASN shorthand via alternateNames / condo project name", () => {
    const root = writeFixtureRoot();
    const result = lookupSunbizStanding({
      entityName: "MURANO GRANDE AT PORTOFINO CONDO ASN INC",
      alternateNames: ["MURANO GRANDE AT PORTOFINO, A CONDO"],
      cwd: root,
    });
    expect(result.status).toBe("found");
    expect(result.match?.documentNumber).toBe("N03000000735");
  });

  it("returns not_found for unknown names when snapshot is loaded", () => {
    const root = writeFixtureRoot();
    const result = lookupSunbizStanding({
      entityName: "COMPLETELY UNRELATED HOA INC",
      cwd: root,
    });
    expect(result.status).toBe("not_found");
    expect(result.snapshotLoaded).toBe(true);
  });

  it("returns unknown when no entity name is provided", () => {
    const root = writeFixtureRoot();
    const result = lookupSunbizStanding({ cwd: root });
    expect(result.status).toBe("unknown");
    expect(result.queryName).toBeNull();
  });
});
