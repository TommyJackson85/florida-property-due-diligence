import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupSeptic } from "./septic";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("septic system lookup", () => {
  it("finds septic inventory points within 1 mi of downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const septic = await lookupSeptic(geo.lat, geo.lon);

    expect(septic.searchRadiusMiles).toBe(1);
    expect(septic.nearbyCount).toBeGreaterThan(0);
    expect(septic.nearest.length).toBeGreaterThan(0);
    expect(septic.nearest.length).toBeLessThanOrEqual(5);
    expect(septic.nearest[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(septic.nearest[0]?.wastewaterClass?.toLowerCase()).toMatch(/septic/);
    expect(septic.source).toBe("FDEP Septic Systems");
  });
});
