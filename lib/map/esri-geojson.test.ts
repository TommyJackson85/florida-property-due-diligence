import { describe, expect, it } from "vitest";
import { esriPolygonToGeoJson } from "./esri-geojson";

describe("esriPolygonToGeoJson", () => {
  it("converts a closed Esri ring to a GeoJSON Polygon", () => {
    const geo = esriPolygonToGeoJson({
      rings: [
        [
          [-80.13, 25.79],
          [-80.12, 25.79],
          [-80.12, 25.8],
          [-80.13, 25.8],
          [-80.13, 25.79],
        ],
      ],
    });
    expect(geo?.type).toBe("Polygon");
    expect(geo?.coordinates).toHaveLength(1);
    expect((geo?.coordinates as number[][][])[0]?.[0]).toEqual([-80.13, 25.79]);
  });

  it("closes an open ring", () => {
    const geo = esriPolygonToGeoJson({
      rings: [
        [
          [-80.1, 25.7],
          [-80.0, 25.7],
          [-80.0, 25.8],
        ],
      ],
    });
    const ring = (geo?.coordinates as number[][][])[0]!;
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });

  it("returns null for empty or malformed geometry", () => {
    expect(esriPolygonToGeoJson(null)).toBeNull();
    expect(esriPolygonToGeoJson({ rings: [] })).toBeNull();
    expect(esriPolygonToGeoJson({ rings: [[[-80, 25]]] })).toBeNull();
  });
});
