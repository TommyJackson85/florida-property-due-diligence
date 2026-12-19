import { describe, expect, it } from "vitest";
import {
  lookupFloodForReport,
  lookupNfipCommunityContext,
  normalizeCommunityPlace,
} from "./flood";

describe("normalizeCommunityPlace", () => {
  it("strips city/of boilerplate", () => {
    expect(normalizeCommunityPlace("MIAMI BEACH, CITY OF")).toBe("MIAMI BEACH");
    expect(normalizeCommunityPlace("Miami Beach")).toBe("MIAMI BEACH");
  });
});

describe("lookupNfipCommunityContext", () => {
  it("finds Miami Beach CRS class from OpenFEMA", async () => {
    const result = await lookupNfipCommunityContext({
      city: "Miami Beach",
      county: "Miami-Dade",
      state: "FL",
    });
    expect(result.community?.communityName.toUpperCase()).toContain(
      "MIAMI BEACH",
    );
    expect(result.community?.participatingInNfip).toBe(true);
    expect(result.community?.communityIdNumber).toMatch(/^\d+$/);
    expect(result.community?.classRating).toBeTruthy();
  }, 20_000);
});

describe("lookupFloodForReport", () => {
  it("returns an NFHL zone for Miami Beach waterfront", async () => {
    // Near 40 Alton / Miami Beach — coastal SFHA in prior GIS checks.
    const result = await lookupFloodForReport({
      lat: 25.7903,
      lon: -80.13,
      city: "Miami Beach",
      county: "Miami-Dade",
    });
    expect(result.status).toBe("found");
    expect(result.floodZone).toBeTruthy();
    expect(typeof result.inSpecialFloodHazardArea).toBe("boolean");
    expect(result.source).toBe("FEMA National Flood Hazard Layer");
    expect(
      result.firmPanelEffectiveDate === null ||
        /^\d{4}-\d{2}-\d{2}$/.test(result.firmPanelEffectiveDate),
    ).toBe(true);
    expect(result.communityEndpoint).toContain("/api/open/v1/");
  }, 30_000);
});
