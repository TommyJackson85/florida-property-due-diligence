import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupCleanMarina } from "./clean-marina";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("Clean Marina lookup", () => {
  it("finds MiaMarina and a CVA pumpout within 1 mi of downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const clean = await lookupCleanMarina(geo.lat, geo.lon);

    expect(clean.searchRadiusMiles).toBe(1);
    expect(clean.nearbyMarinaCount).toBeGreaterThan(0);
    expect(clean.nearestMarinas[0]?.name.toLowerCase()).toMatch(/marina|bayside|miami/);
    expect(clean.nearestMarinas[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(clean.nearbyPumpoutCount).toBeGreaterThan(0);
    expect(clean.nearestPumpouts[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(clean.source).toBe("FDEP Clean Marinas / Clean Vessel Act");
  });
});
