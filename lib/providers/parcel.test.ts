import { describe, expect, it } from "vitest";
import { geocodeAddress } from "@/lib/geocode";
import { lookupParcelBuildingFacts } from "./parcel";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("lookupParcelBuildingFacts", () => {
  it("returns building facts without owner names for a Miami address", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const facts = await lookupParcelBuildingFacts(geo.lat, geo.lon);

    expect(facts.parcelId.length).toBeGreaterThan(0);
    expect(facts.county).toBe("Miami-Dade");
    expect(facts.yearBuilt).toBeTypeOf("number");
    expect(facts.yearBuilt).toBeGreaterThan(1900);
    expect(facts.stories).toBeNull();
    expect(facts.dorUseCode).toBeTruthy();
    expect(facts.assessedValue).toBeGreaterThan(0);
    expect(facts.source).toBe("Florida DOR Statewide Cadastral");
    expect(facts.sourceUrl).toContain("FeatureServer");
    expect(Number.isNaN(Date.parse(facts.retrievedAt))).toBe(false);

    const blob = JSON.stringify(facts).toLowerCase();
    expect(blob).not.toMatch(/own_name/);
    expect(Object.keys(facts)).not.toContain("ownerName");
  });
});
