import { afterEach, describe, expect, it } from "vitest";
import {
  clearCondoRegistryCache,
  lookupDbprCondoProject,
} from "./condo-registry";

afterEach(() => {
  clearCondoRegistryCache();
});

describe("lookupDbprCondoProject", () => {
  it("finds a unique Miami Beach project from the MD snapshot", async () => {
    const result = await lookupDbprCondoProject({
      address: "40 Alton Road, Miami Beach, FL 33139",
      county: "Miami-Dade",
    });

    expect(result.regionLoaded).toBe(true);
    expect(result.status).toBe("found");
    expect(result.match?.projectNumber).toBe("PR1G025754");
    expect(result.match?.condoName.toUpperCase()).toContain("MURANO GRANDE");
    expect(result.match?.managingEntityNumber).toMatch(/^MA/i);
    expect(result.sourceUrl).toContain("myfloridalicense.com");
  });

  it("returns not_found for an address with no registry match in a loaded county", async () => {
    const result = await lookupDbprCondoProject({
      address: "1 Neverland Lane, Miami, FL 33101",
      county: "Dade",
    });

    expect(result.regionLoaded).toBe(true);
    expect(result.status).toBe("not_found");
    expect(result.match).toBeNull();
  });

  it("marks multi-project shared addresses as unknown (ambiguous)", async () => {
    // Camelot One/Two/Three share 9280 SW 150TH AVE in the MD extract.
    const result = await lookupDbprCondoProject({
      address: "9280 SW 150th Ave, Miami, FL 33196",
      county: "Dade",
    });

    expect(result.status).toBe("unknown");
    expect(result.ambiguous).toBe(true);
  });
});
