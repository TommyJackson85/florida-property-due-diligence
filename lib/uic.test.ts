import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupUic } from "./uic";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("UIC lookup", () => {
  it("finds Class V wells downtown and Class I at Virginia Key WWTP", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const uic = await lookupUic(geo.lat, geo.lon);

    expect(uic.classVSearchRadiusMiles).toBe(0.5);
    expect(uic.nearbyClassVFacilityCount).toBeGreaterThan(0);
    expect(uic.nearestClassV[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(uic.classISearchRadiusMiles).toBe(5);
    expect(uic.nearbyClassIFacilityCount).toBeGreaterThan(0);
    expect(uic.nearestClassI[0]?.name.toLowerCase()).toMatch(/wwtp|wastewater/);
    expect(uic.source).toBe("FDEP Underground Injection Control");
  });
});
