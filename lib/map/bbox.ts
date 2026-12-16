import type { Report, ReportLocation, ReportPolygonGeoJson } from "@/lib/types/report";

export type LonLatBbox = {
  west: number;
  south: number;
  east: number;
  north: number;
};

const MIN_PAD_DEG = 0.0012;
/** Cap how far flood vertices can expand the frame from the pin. */
const MAX_FLOOD_EXPAND_DEG = 0.006;

function expandWithPoint(
  bbox: LonLatBbox,
  lon: number,
  lat: number,
): LonLatBbox {
  return {
    west: Math.min(bbox.west, lon),
    south: Math.min(bbox.south, lat),
    east: Math.max(bbox.east, lon),
    north: Math.max(bbox.north, lat),
  };
}

function forEachVertex(
  geometry: ReportPolygonGeoJson | null | undefined,
  visit: (lon: number, lat: number) => void,
) {
  if (!geometry) return;
  try {
    if (geometry.type === "Polygon") {
      for (const ring of geometry.coordinates as number[][][]) {
        for (const [lon, lat] of ring) {
          if (lon != null && lat != null) visit(lon, lat);
        }
      }
      return;
    }
    for (const poly of geometry.coordinates as number[][][][]) {
      for (const ring of poly) {
        for (const [lon, lat] of ring) {
          if (lon != null && lat != null) visit(lon, lat);
        }
      }
    }
  } catch {
    // ignore malformed geometry
  }
}

/**
 * Local map frame for PDF/static basemap: pin + parcel, with a capped flood
 * contribution so huge SFHA polygons do not zoom the snapshot out to city scale.
 */
export function computeMapBbox(report: {
  location?: ReportLocation | null;
  parcelGeometry?: ReportPolygonGeoJson | null;
  floodZoneGeometry?: ReportPolygonGeoJson | null;
}): LonLatBbox | null {
  const loc = report.location;
  if (!loc) return null;

  let bbox: LonLatBbox = {
    west: loc.lon - MIN_PAD_DEG,
    south: loc.lat - MIN_PAD_DEG,
    east: loc.lon + MIN_PAD_DEG,
    north: loc.lat + MIN_PAD_DEG,
  };

  forEachVertex(report.parcelGeometry, (lon, lat) => {
    bbox = expandWithPoint(bbox, lon, lat);
  });

  forEachVertex(report.floodZoneGeometry, (lon, lat) => {
    if (
      Math.abs(lon - loc.lon) > MAX_FLOOD_EXPAND_DEG ||
      Math.abs(lat - loc.lat) > MAX_FLOOD_EXPAND_DEG
    ) {
      return;
    }
    bbox = expandWithPoint(bbox, lon, lat);
  });

  // Extra margin so strokes are not clipped at the edge.
  const spanLon = Math.max(bbox.east - bbox.west, MIN_PAD_DEG * 2);
  const spanLat = Math.max(bbox.north - bbox.south, MIN_PAD_DEG * 2);
  const padLon = spanLon * 0.12;
  const padLat = spanLat * 0.12;
  return {
    west: bbox.west - padLon,
    south: bbox.south - padLat,
    east: bbox.east + padLon,
    north: bbox.north + padLat,
  };
}

export function computeMapBboxForReport(report: Report): LonLatBbox | null {
  return computeMapBbox(report);
}
