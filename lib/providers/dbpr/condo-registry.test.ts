import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  clearCondoRegistryCache,
  lookupDbprCondoProject,
} from "./condo-registry";

const CSV_HEADER =
  '"Project Number","File Number","Condo Name","County","Street City State Zip","Units","Recorded Date","Primary Status","Secondary Status","Managing Entity Number","Managing Entity Name"';

function csvRow(cols: string[]): string {
  return cols.map((col) => `"${col}"`).join(",");
}

/** Synthetic rows for matcher tests — not a committed raw DBPR extract. */
function writeFixtureRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "dbpr-condo-"));
  const dir = path.join(root, "data", "dbpr", "condo");
  mkdirSync(dir, { recursive: true });
  const md = [
    CSV_HEADER,
    csvRow([
      "PR1M007961",
      "48126",
      "CAMELOT ONE, A CONDO",
      "Dade",
      "9280 SW 150TH AVE, MIAMI, FL 33196",
      "40",
      "08/06/1984",
      "Approved",
      "Delinquent",
      "MA00010981",
      "CCA CONDOMINIUMS ASSOCIATION, INC.",
    ]),
    csvRow([
      "PR1M007962",
      "48127",
      "CAMELOT TWO A CONDO",
      "Dade",
      "9280 SW 150TH AVE, MIAMI, FL 33196",
      "54",
      "12/18/1984",
      "Approved",
      "Delinquent",
      "MA00010981",
      "CCA CONDOMINIUMS ASSOCIATION, INC.",
    ]),
    csvRow([
      "PR1G025754",
      "46675",
      "MURANO GRANDE AT PORTOFINO, A CONDO",
      "Dade",
      "40 ALTON ROAD, MIAMI BEACH, FL 33139",
      "270",
      "03/31/2003",
      "Approved",
      "Recorded",
      "MA00024147",
      "MURANO GRANDE AT PORTOFINO CONDO ASSOC.,INC.",
    ]),
    csvRow([
      "PR1X015419",
      "68568",
      "ROMONT GARDENS ANDOVER G",
      "Dade",
      "100 NW 204TH ST, MIAMI, FL 33169",
      "20",
      "01/01/1965",
      "Approved",
      "Recorded",
      "MA00005425",
      "ROMONT GARDENS ANDOVER G CONDO ASSN INC",
    ]),
  ].join("\n");
  writeFileSync(path.join(dir, "Condo_MD.csv"), `${md}\n`);
  writeFileSync(
    path.join(root, "data", "dbpr", "manifest.json"),
    JSON.stringify({ retrievedAt: "2026-12-14T00:00:00.000Z", files: [] }),
  );
  return root;
}

afterEach(() => {
  clearCondoRegistryCache();
});

describe("lookupDbprCondoProject", () => {
  it("returns unknown when regional extracts are missing", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "dbpr-condo-missing-"));
    const result = await lookupDbprCondoProject(
      {
        address: "40 Alton Road, Miami Beach, FL 33139",
        county: "Miami-Dade",
      },
      root,
    );
    expect(result.regionLoaded).toBe(false);
    expect(result.status).toBe("unknown");
    expect(result.match).toBeNull();
  });

  it("finds a unique Miami Beach project from a fixture snapshot", async () => {
    const root = writeFixtureRoot();
    const result = await lookupDbprCondoProject(
      {
        address: "40 Alton Road, Miami Beach, FL 33139",
        county: "Miami-Dade",
      },
      root,
    );

    expect(result.regionLoaded).toBe(true);
    expect(result.status).toBe("found");
    expect(result.match?.projectNumber).toBe("PR1G025754");
    expect(result.match?.condoName.toUpperCase()).toContain("MURANO GRANDE");
    expect(result.match?.managingEntityNumber).toMatch(/^MA/i);
    expect(result.sourceUrl).toContain("myfloridalicense.com");
  });

  it("returns not_found for an address with no registry match in a loaded county", async () => {
    const root = writeFixtureRoot();
    const result = await lookupDbprCondoProject(
      {
        address: "1 Neverland Lane, Miami, FL 33101",
        county: "Dade",
      },
      root,
    );

    expect(result.regionLoaded).toBe(true);
    expect(result.status).toBe("not_found");
    expect(result.match).toBeNull();
  });

  it("marks multi-project shared addresses as unknown (ambiguous)", async () => {
    const root = writeFixtureRoot();
    const result = await lookupDbprCondoProject(
      {
        address: "9280 SW 150th Ave, Miami, FL 33196",
        county: "Dade",
      },
      root,
    );

    expect(result.status).toBe("unknown");
    expect(result.ambiguous).toBe(true);
  });

  it("does not match downtown SE 2nd St to Romont Gardens on NW 204th", async () => {
    const root = writeFixtureRoot();
    const result = await lookupDbprCondoProject(
      {
        address: "100 SE 2nd St, Miami, FL 33131",
        county: "Miami-Dade",
      },
      root,
    );

    expect(result.regionLoaded).toBe(true);
    expect(result.status).toBe("not_found");
    expect(result.match).toBeNull();
  });

  it("still finds Romont Gardens Andover G at its fixture address", async () => {
    const root = writeFixtureRoot();
    const result = await lookupDbprCondoProject(
      {
        address: "100 NW 204th St, Miami, FL 33169",
        county: "Dade",
      },
      root,
    );

    expect(result.status).toBe("found");
    expect(result.match?.condoName.toUpperCase()).toContain("ROMONT");
    expect(result.match?.condoName.toUpperCase()).toContain("ANDOVER G");
  });
});
