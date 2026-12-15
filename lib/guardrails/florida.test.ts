import { describe, expect, it } from "vitest";
import {
  addressIndicatesFlorida,
  assertFloridaScreeningTarget,
  FloridaGuardError,
  pointInFlorida,
} from "./florida";

describe("addressIndicatesFlorida", () => {
  it("accepts FL and Florida forms", () => {
    expect(addressIndicatesFlorida("40 Alton Rd, Miami Beach, FL 33139")).toBe(
      true,
    );
    expect(addressIndicatesFlorida("100 SE 2nd St, Miami, Florida")).toBe(true);
    expect(addressIndicatesFlorida("Tampa, FL")).toBe(true);
  });

  it("rejects out-of-state strings", () => {
    expect(addressIndicatesFlorida("1 Infinite Loop, Cupertino, CA")).toBe(
      false,
    );
    expect(addressIndicatesFlorida("Austin, TX 78701")).toBe(false);
  });
});

describe("pointInFlorida", () => {
  it("accepts Miami and rejects NYC", () => {
    expect(pointInFlorida(25.7617, -80.1918)).toBe(true);
    expect(pointInFlorida(40.7128, -74.006)).toBe(false);
  });
});

describe("assertFloridaScreeningTarget", () => {
  it("passes for a Florida matched address + point", () => {
    expect(() =>
      assertFloridaScreeningTarget({
        matchedAddress: "40 ALTON RD, MIAMI BEACH, FL, 33139",
        lat: 25.79,
        lon: -80.14,
      }),
    ).not.toThrow();
  });

  it("fails closed when address or point is outside Florida", () => {
    expect(() =>
      assertFloridaScreeningTarget({
        matchedAddress: "1 INFINITE LOOP, CUPERTINO, CA, 95014",
        lat: 37.33,
        lon: -122.03,
      }),
    ).toThrow(FloridaGuardError);

    expect(() =>
      assertFloridaScreeningTarget({
        matchedAddress: "SOMEWHERE, FL",
        lat: 40.7,
        lon: -74.0,
      }),
    ).toThrow(FloridaGuardError);
  });
});
