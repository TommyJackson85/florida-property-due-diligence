import { describe, expect, it } from "vitest";
import { geocodeAddress, GeocodeError } from "./geocode";
import { lookupFloodHazard } from "./fema";
import { lookupParcel } from "./parcel";
import { lookupEvacuationZone } from "./evac";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("address property check", () => {
  it("geocodes a known Florida address and returns flood, parcel, and evacuation data", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);

    expect(geo.lat).toBeTypeOf("number");
    expect(geo.lon).toBeTypeOf("number");
    expect(geo.address.toLowerCase()).toContain("miami");
    expect(geo.address.toUpperCase()).toContain("FL");

    const flood = await lookupFloodHazard(geo.lat, geo.lon);

    expect(flood.floodZone.length).toBeGreaterThan(0);
    expect(typeof flood.inSpecialFloodHazardArea).toBe("boolean");
    expect(flood.source).toBe("FEMA National Flood Hazard Layer");
    expect(Number.isNaN(Date.parse(flood.retrievedAt))).toBe(false);

    const parcel = await lookupParcel(geo.lat, geo.lon);

    expect(parcel.parcelId.length).toBeGreaterThan(0);
    expect(parcel.source).toBe("Florida DOR Statewide Cadastral");
    expect(Number.isNaN(Date.parse(parcel.retrievedAt))).toBe(false);
    expect(parcel.county).toBe("Miami-Dade");

    const evacuation = await lookupEvacuationZone(geo.lat, geo.lon);

    expect(evacuation.inEvacuationZone).toBe(true);
    expect(evacuation.zone).toBeTruthy();
    expect(evacuation.county?.toUpperCase()).toContain("MIAMI");
    expect(evacuation.source).toBe("Florida Know Your Zone (FDEM)");
    expect(Number.isNaN(Date.parse(evacuation.retrievedAt))).toBe(false);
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
