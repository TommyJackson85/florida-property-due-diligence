import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupPws } from "./pws";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("PWS lookup", () => {
  it("finds MDWASA plants, wells, and LSLI within 10 mi of downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const pws = await lookupPws(geo.lat, geo.lon);

    expect(pws.searchRadiusMiles).toBe(10);
    expect(pws.nearbyPlantCount).toBeGreaterThan(0);
    expect(pws.nearestPlants[0]?.name.toUpperCase()).toMatch(/MDWASA|MIAMI/);
    expect(pws.nearestPlants[0]?.distanceMiles).toBeLessThanOrEqual(10);
    expect(pws.nearbyWellCount).toBeGreaterThan(0);
    expect(pws.nearestWellSystems[0]?.distanceMiles).toBeLessThanOrEqual(10);
    expect(pws.nearbyLsliCount).toBeGreaterThan(0);
    expect(pws.nearestLsli[0]?.name.toUpperCase()).toMatch(/MDWASA|MIAMI/);
    expect((pws.nearestLsli[0]?.unknownCount ?? 0)).toBeGreaterThan(0);
    expect(pws.source).toBe("FDEP Public Water Supply (PWS)");
  });
});
