import { afterEach, describe, expect, it, vi } from "vitest";

describe("lookupWetlandPolygon", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("returns the nearest wetland GeoJSON within search radius", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("MapServer?f=json") || url.endsWith("/MapServer?f=json")) {
        return new Response(
          JSON.stringify({ layers: [{ id: 0, name: "Wetlands" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          features: [
            {
              attributes: { WETLAND_TYPE: "Estuarine", ATTRIBUTE: "E1UBL" },
              geometry: {
                rings: [
                  [
                    [-80.139, 25.769],
                    [-80.138, 25.769],
                    [-80.138, 25.77],
                    [-80.139, 25.77],
                    [-80.139, 25.769],
                  ],
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const { lookupWetlandPolygon } = await import("./wetlands");
    const geo = await lookupWetlandPolygon(25.77, -80.138);
    expect(geo?.type).toBe("Polygon");
    expect((geo?.coordinates as number[][][])[0]?.[0]).toEqual([
      -80.139, 25.769,
    ]);
  });

  it("returns null when the service fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const { lookupWetlandPolygon } = await import("./wetlands");
    await expect(lookupWetlandPolygon(25.77, -80.138)).resolves.toBeNull();
  });
});
