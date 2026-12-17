import { afterEach, describe, expect, it, vi } from "vitest";

function layerDirectoryResponse() {
  return new Response(
    JSON.stringify({
      layers: [{ id: 12, name: "Evacuation_Zones_20240226" }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("lookupEvacuationZone", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("throws EvacError when the FeatureServer returns HTTP errors", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("FeatureServer?f=json")) {
        return layerDirectoryResponse();
      }
      return new Response("boom", { status: 503 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { lookupEvacuationZone, EvacError } = await import("./evac");
    await expect(lookupEvacuationZone(25.77, -80.138)).rejects.toBeInstanceOf(
      EvacError,
    );
  });

  it("throws EvacError when the query payload includes an ArcGIS error", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("FeatureServer?f=json")) {
        return layerDirectoryResponse();
      }
      return new Response(
        JSON.stringify({ error: { message: "Unable to complete operation" } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const { lookupEvacuationZone, EvacError } = await import("./evac");
    await expect(lookupEvacuationZone(25.77, -80.138)).rejects.toBeInstanceOf(
      EvacError,
    );
  });

  it("returns inEvacuationZone false only on a valid empty feature set", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("FeatureServer?f=json")) {
        return layerDirectoryResponse();
      }
      return new Response(JSON.stringify({ features: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { lookupEvacuationZone } = await import("./evac");
    const result = await lookupEvacuationZone(28.5, -81.3);
    expect(result.inEvacuationZone).toBe(false);
    expect(result.zone).toBeNull();
    expect(result.source).toBe("Florida Know Your Zone (FDEM)");
  });

  it("maps an intersecting zone without treating it as an error", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("FeatureServer?f=json")) {
        return layerDirectoryResponse();
      }
      return new Response(
        JSON.stringify({
          features: [
            {
              attributes: {
                EZone: "B",
                County_Nam: "Miami-Dade",
                Region: "Southeast",
                STATUS: "None",
              },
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

    const { lookupEvacuationZone } = await import("./evac");
    const result = await lookupEvacuationZone(25.77, -80.138);
    expect(result.inEvacuationZone).toBe(true);
    expect(result.zone).toBe("B");
    expect(result.county).toBe("Miami-Dade");
  });

  it("shares one FeatureServer query between attribute and polygon lookups", async () => {
    let queryCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("FeatureServer?f=json")) {
        return layerDirectoryResponse();
      }
      queryCount += 1;
      return new Response(
        JSON.stringify({
          features: [
            {
              attributes: { EZone: "A", County_Nam: "Pinellas" },
              geometry: {
                rings: [
                  [
                    [-82.8, 27.7],
                    [-82.7, 27.7],
                    [-82.7, 27.8],
                    [-82.8, 27.8],
                    [-82.8, 27.7],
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

    const { lookupEvacuationZone, lookupEvacuationZonePolygon } = await import(
      "./evac"
    );
    const [attrs, polygon] = await Promise.all([
      lookupEvacuationZone(27.75, -82.75),
      lookupEvacuationZonePolygon(27.75, -82.75),
    ]);
    expect(attrs.zone).toBe("A");
    expect(polygon?.type).toBe("Polygon");
    expect(queryCount).toBe(1);
  });
});
