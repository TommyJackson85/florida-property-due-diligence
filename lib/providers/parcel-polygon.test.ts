import { afterEach, describe, expect, it, vi } from "vitest";

describe("lookupParcelPolygon", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("returns GeoJSON when cadastral geometry is present", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/FeatureServer?f=json") || url.includes("FeatureServer?f=json")) {
        return new Response(
          JSON.stringify({ layers: [{ id: 0, name: "CADASTRAL_DOR" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/0/query") && url.includes("returnGeometry=true")) {
        return new Response(
          JSON.stringify({
            features: [
              {
                attributes: {
                  PARCEL_ID: "0242032340001",
                  PARCELNO: "0242032340001",
                  PHY_ADDR1: "90 ALTON RD",
                  CO_NO: 23,
                  DOR_UC: "004",
                },
                geometry: {
                  rings: [
                    [
                      [-80.138, 25.77],
                      [-80.137, 25.77],
                      [-80.137, 25.771],
                      [-80.138, 25.771],
                      [-80.138, 25.77],
                    ],
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ features: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { lookupParcelPolygon } = await import("./parcel");
    const geo = await lookupParcelPolygon(25.77, -80.138);
    expect(geo?.type).toBe("Polygon");
    expect((geo?.coordinates as number[][][])[0]?.[0]).toEqual([
      -80.138, 25.77,
    ]);
  });

  it("returns null when the service errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));
    const { lookupParcelPolygon } = await import("./parcel");
    await expect(lookupParcelPolygon(25.77, -80.138)).resolves.toBeNull();
  });
});
