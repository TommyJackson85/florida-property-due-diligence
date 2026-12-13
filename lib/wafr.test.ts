import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupWafr } from "./wafr";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("WAFR lookup", () => {
  it("finds NPDES stormwater downtown and wastewater facilities within 2 mi", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const wafr = await lookupWafr(geo.lat, geo.lon);

    expect(wafr.stormwaterSearchRadiusMiles).toBe(0.5);
    expect(wafr.nearbyStormwaterCount).toBeGreaterThan(0);
    expect(wafr.nearestStormwater.length).toBeGreaterThan(0);
    expect(wafr.nearestStormwater[0]?.distanceMiles).toBeLessThanOrEqual(0.5);

    expect(wafr.wastewaterSearchRadiusMiles).toBe(2);
    expect(wafr.nearbyWastewaterCount).toBeGreaterThan(0);
    expect(wafr.nearestWastewater[0]?.name.toLowerCase()).toMatch(
      /cemex|titan|concrete|jackson/,
    );
    expect(wafr.nearestWastewater[0]?.distanceMiles).toBeLessThanOrEqual(2);
    expect(wafr.source).toBe("FDEP Wastewater Facility Regulation (WAFR)");
  });
});
