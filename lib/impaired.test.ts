import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupImpairedWaters } from "./impaired";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("impaired waters lookup", () => {
  it("flags downtown Miami as inside the Miami River impaired WBID", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const impaired = await lookupImpairedWaters(geo.lat, geo.lon);

    expect(impaired.searchRadiusMiles).toBe(1);
    expect(impaired.inImpairedWater).toBe(true);
    expect(impaired.waterbodyName?.toLowerCase()).toMatch(/miami river/);
    expect(impaired.wbid).toBeTruthy();
    expect(impaired.parameters.join(" ").toLowerCase()).toMatch(/enterococci/);
    expect(impaired.nearbyCount).toBeGreaterThan(0);
    expect(impaired.nearest.length).toBeGreaterThan(0);
    expect(impaired.nearest.length).toBeLessThanOrEqual(5);
    expect(impaired.nearest[0]?.name.length).toBeGreaterThan(0);
    expect(impaired.nearest[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(impaired.source).toBe("FDEP Impaired Waters");
    expect(Number.isNaN(Date.parse(impaired.retrievedAt))).toBe(false);
  });
});
