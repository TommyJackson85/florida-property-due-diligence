/**
 * Shared Esri polygon → GeoJSON helpers for report map overlays.
 */

export type EsriRing = number[][];

export type EsriGeometry = {
  rings?: EsriRing[];
  type?: string;
};

export type MapPolygonGeoJson = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

/**
 * Convert Esri polygon rings (lon/lat) to GeoJSON Polygon or MultiPolygon.
 * Returns null when rings are missing or malformed.
 */
export function esriPolygonToGeoJson(
  geometry: EsriGeometry | null | undefined,
): MapPolygonGeoJson | null {
  const rings = geometry?.rings;
  if (!rings || rings.length === 0) return null;

  const closed: number[][][] = [];
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    const coords = ring
      .filter((pt) => Array.isArray(pt) && pt.length >= 2)
      .map((pt) => [Number(pt[0]), Number(pt[1])] as number[]);
    if (coords.length < 3) continue;
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) {
      coords.push([first[0]!, first[1]!]);
    }
    closed.push(coords);
  }
  if (closed.length === 0) return null;

  // Typical Esri polygon: first ring exterior, rest holes.
  return { type: "Polygon", coordinates: closed };
}
