import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupArms } from "./arms";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("ARMS air quality lookup", () => {
  it("finds active ARMS facilities and AQI monitors near downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const arms = await lookupArms(geo.lat, geo.lon);

    expect(arms.facilitySearchRadiusMiles).toBe(1);
    expect(arms.airQualitySearchRadiusMiles).toBe(5);
    expect(arms.nearbyFacilityCount).toBeGreaterThan(0);
    expect(arms.nearbyActiveCount).toBeGreaterThan(0);
    expect(arms.nearestFacilities[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(arms.nearbyMonitorCount).toBeGreaterThan(0);
    expect(arms.nearestMonitors[0]?.name.toLowerCase()).toMatch(/miami|rosenstiel|fire/);
    expect(arms.nearestMonitors[0]?.distanceMiles).toBeLessThanOrEqual(5);
    expect(arms.source).toBe("FDEP Air Resource Management (ARMS)");
  });
});
