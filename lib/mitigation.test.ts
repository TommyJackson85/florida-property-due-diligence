import { describe, expect, it } from "vitest";
import { geocodeAddress } from "./geocode";
import { lookupMitigation } from "./mitigation";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("mitigation bank lookup", () => {
  it("finds service areas and Pembroke Pines bank near downtown Miami", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);
    const mitigation = await lookupMitigation(geo.lat, geo.lon);

    expect(mitigation.searchRadiusMiles).toBe(25);
    expect(mitigation.inServiceArea).toBe(true);
    expect(mitigation.serviceAreaCount).toBeGreaterThan(0);
    expect(
      mitigation.serviceAreas.some((area) =>
        area.name.toLowerCase().includes("pembroke"),
      ),
    ).toBe(true);
    expect(mitigation.nearbyBankCount).toBeGreaterThan(0);
    expect(mitigation.nearestBanks[0]?.name.toLowerCase()).toMatch(/pembroke/);
    expect(mitigation.nearestBanks[0]?.distanceMiles).toBeLessThanOrEqual(25);
    expect(mitigation.source).toBe("FDEP Mitigation Banks");
  });
});
