import { computeMapBboxForReport } from "@/lib/map/bbox";
import { fetchStaticBasemapPng } from "@/lib/map/static-basemap";
import type { Report, ReportPolygonGeoJson } from "@/lib/types/report";

export type MapSnapshot = {
  pngBytes: Uint8Array;
  width: number;
  height: number;
  bbox: {
    west: number;
    south: number;
    east: number;
    north: number;
  };
  /** Layers drawn on top of the basemap in the PDF (default map view). */
  parcelGeometry: ReportPolygonGeoJson | null;
  floodZoneGeometry: ReportPolygonGeoJson | null;
  location: { lat: number; lon: number };
};

/**
 * Soft-build a PDF map snapshot (basemap + default overlays).
 * Never throws — returns null when location or basemap is unavailable.
 */
export async function buildMapSnapshot(
  report: Report,
): Promise<MapSnapshot | null> {
  const location = report.location;
  if (!location) return null;

  const bbox = computeMapBboxForReport(report);
  if (!bbox) return null;

  const basemap = await fetchStaticBasemapPng(bbox);
  if (!basemap) return null;

  return {
    pngBytes: basemap.pngBytes,
    width: basemap.width,
    height: basemap.height,
    bbox: basemap.bbox,
    parcelGeometry: report.parcelGeometry ?? null,
    floodZoneGeometry: report.floodZoneGeometry ?? null,
    location,
  };
}
