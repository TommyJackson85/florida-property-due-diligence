import { afterEach, describe, expect, it, vi } from "vitest";

describe("lookupEvacuationZonePolygon", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("returns GeoJSON when an evacuation zone intersects", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("FeatureServer?f=json")) {
        return new Response(
          JSON.stringify({
            layers: [{ id: 12, name: "Evacuation_Zones_20240226" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          features: [
            {
              attributes: { EZone: "B" },
              geometry: {
                rings: [
                  [
                    [-80.14, 25.77],
                    [-80.13, 25.77],
                    [-80.13, 25.78],
                    [-80.14, 25.78],
                    [-80.14, 25.77],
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

    const { lookupEvacuationZonePolygon } = await import("./evac");
    const geo = await lookupEvacuationZonePolygon(25.77, -80.138);
    expect(geo?.type).toBe("Polygon");
    expect((geo?.coordinates as number[][][])[0]?.[0]).toEqual([
      -80.14, 25.77,
    ]);
  });

  it("returns null when the service fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const { lookupEvacuationZonePolygon } = await import("./evac");
    await expect(
      lookupEvacuationZonePolygon(25.77, -80.138),
    ).resolves.toBeNull();
  });
});
