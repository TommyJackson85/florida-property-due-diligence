import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupBmap } from "./bmap";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("BMAP / restoration plan lookup", () => {
  it("finds Wagner Creek alternative restoration plan near downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const bmap = await lookupBmap(geo.lat, geo.lon);

    expect(bmap.searchRadiusMiles).toBe(5);
    expect(bmap.inBmap).toBe(false);
    expect(bmap.inSpringsPriorityFocusArea).toBe(false);
    expect(bmap.inAlternativeRestorationPlan).toBe(false);
    expect(bmap.nearbyAlternativePlanCount).toBeGreaterThan(0);
    expect(bmap.nearestAlternativePlans[0]?.name.toLowerCase()).toMatch(
      /wagner/,
    );
    expect(bmap.nearestAlternativePlans[0]?.distanceMiles).toBeLessThanOrEqual(
      5,
    );
    expect(bmap.source).toBe("FDEP Statewide BMAP");
  });
});
