import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupAquatic } from "./aquatic";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("aquatic preserve lookup", () => {
  it("finds Biscayne Bay nearby and Bayfront Park beach access downtown", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const aquatic = await lookupAquatic(geo.lat, geo.lon);

    expect(aquatic.searchRadiusMiles).toBe(1);
    expect(aquatic.inAquaticPreserve).toBe(false);
    expect(aquatic.nearbyPreserveCount).toBeGreaterThan(0);
    expect(aquatic.nearestPreserves[0]?.name.toLowerCase()).toMatch(
      /biscayne/,
    );
    expect(aquatic.nearestPreserves[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(aquatic.nearbyBeachAccessCount).toBeGreaterThan(0);
    expect(aquatic.nearestBeachAccess[0]?.name.toLowerCase()).toMatch(
      /bayfront|brickell|miami/,
    );
    expect(aquatic.nearestBeachAccess[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(aquatic.source).toBe("FDEP Aquatic Preserves");
  });
});
