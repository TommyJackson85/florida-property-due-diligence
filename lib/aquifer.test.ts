import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { drasticVulnerability, lookupAquifer } from "./aquifer";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("aquifer DRASTIC lookup", () => {
  it("maps vulnerability bands from DRASTIC index", () => {
    expect(drasticVulnerability(70)).toBe("Low");
    expect(drasticVulnerability(90)).toBe("Low-moderate");
    expect(drasticVulnerability(120)).toBe("Moderate");
    expect(drasticVulnerability(150)).toBe("High");
    expect(drasticVulnerability(200)).toBe("Very high");
  });

  it("finds high surficial DRASTIC vulnerability downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const aquifer = await lookupAquifer(geo.lat, geo.lon);

    expect(aquifer.surficial).not.toBeNull();
    expect(aquifer.surficial?.index).toBeGreaterThan(150);
    expect(aquifer.surficial?.vulnerability).toMatch(/high/i);
    expect(aquifer.pesticideSurficial).not.toBeNull();
    expect(aquifer.pesticideSurficial?.index).toBeGreaterThan(150);
    expect(aquifer.highestIndex).toBeGreaterThan(150);
    expect(aquifer.source).toBe("FDEP Aquifer DRASTIC");
  });
});
