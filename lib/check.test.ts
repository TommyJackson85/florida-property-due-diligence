import { describe, expect, it } from "vitest";
import { geocodeAddress, GeocodeError } from "./geocode";
import { lookupFloodHazard } from "./fema";

const KNOWN_FLORIDA_ADDRESS = "1600 E Sunrise Blvd, Fort Lauderdale, FL";

describe("address flood check", () => {
  it("geocodes a known Florida address and returns a FEMA flood zone", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);

    expect(geo.lat).toBeTypeOf("number");
    expect(geo.lon).toBeTypeOf("number");
    expect(geo.address.toLowerCase()).toContain("fort lauderdale");
    expect(geo.address.toUpperCase()).toContain("FL");

    const flood = await lookupFloodHazard(geo.lat, geo.lon);

    expect(flood.floodZone.length).toBeGreaterThan(0);
    expect(typeof flood.inSpecialFloodHazardArea).toBe("boolean");
    expect(flood.source).toBe("FEMA National Flood Hazard Layer");
    expect(Number.isNaN(Date.parse(flood.retrievedAt))).toBe(false);
  });

  it("returns a clear error for an invalid address", async () => {
    await expect(
      geocodeAddress("zzzxnotanaddress99999 Nowhereville, ZZ 00000"),
    ).rejects.toBeInstanceOf(GeocodeError);

    await expect(
      geocodeAddress("zzzxnotanaddress99999 Nowhereville, ZZ 00000"),
    ).rejects.toThrow(/no matching/i);
  });
});
