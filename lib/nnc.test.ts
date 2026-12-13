import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupNnc } from "./nnc";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("NNC lookup", () => {
  it("finds South stream region and Biscayne Bay estuary NNC near downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const nnc = await lookupNnc(geo.lat, geo.lon);

    expect(nnc.searchRadiusMiles).toBe(5);
    expect(nnc.inStreamNutrientRegion).toBe(true);
    expect(nnc.streamRegion?.toLowerCase()).toBe("south");
    expect(nnc.nearbyEstuaryCount).toBeGreaterThan(0);
    expect(nnc.nearestEstuaries[0]?.estuary.toLowerCase()).toMatch(/biscayne/);
    expect(nnc.nearestEstuaries[0]?.distanceMiles).toBeLessThanOrEqual(5);
    expect(nnc.source).toBe("FDEP Numeric Nutrient Criteria (NNC)");
  });
});
