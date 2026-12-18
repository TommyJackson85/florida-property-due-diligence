"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { ReportLocation, ReportPolygonGeoJson } from "@/lib/types/report";
import { mapTileAttribution, mapTileUrl } from "@/lib/map/tiles";
import "leaflet/dist/leaflet.css";

type ReportMapInnerProps = {
  location: ReportLocation;
  floodZoneGeometry: ReportPolygonGeoJson | null;
  parcelGeometry: ReportPolygonGeoJson | null;
  evacZoneGeometry: ReportPolygonGeoJson | null;
  wetlandGeometry: ReportPolygonGeoJson | null;
  /** Stable framing sources — not affected by overlay toggles. */
  fitParcelGeometry: ReportPolygonGeoJson | null;
  fitFloodGeometry: ReportPolygonGeoJson | null;
};

const pinIcon = L.divIcon({
  className: "report-map-pin",
  html:
    '<span style="display:block;width:14px;height:14px;border-radius:50%;' +
    "background:#0f766e;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)" +
    '"></span>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function collectPoints(
  geometry: ReportPolygonGeoJson | null,
  into: L.LatLngExpression[],
) {
  if (!geometry) return;
  try {
    if (geometry.type === "Polygon") {
      for (const ring of geometry.coordinates as number[][][]) {
        for (const [lon, lat] of ring) {
          if (lat != null && lon != null) into.push([lat, lon]);
        }
      }
    } else if (geometry.type === "MultiPolygon") {
      for (const poly of geometry.coordinates as number[][][][]) {
        for (const ring of poly) {
          for (const [lon, lat] of ring) {
            if (lat != null && lon != null) into.push([lat, lon]);
          }
        }
      }
    }
  } catch {
    // Bad geometry: ignore for bounds.
  }
}

function polygonLatLngs(
  geometry: ReportPolygonGeoJson,
): L.LatLngExpression[][] | null {
  try {
    if (geometry.type === "Polygon") {
      const rings = geometry.coordinates as number[][][];
      return rings.map((ring) =>
        ring.map(([lon, lat]) => [lat!, lon!] as L.LatLngExpression),
      );
    }
    const polys = geometry.coordinates as number[][][][];
    const first = polys[0] ?? [];
    return first.map((ring) =>
      ring.map(([lon, lat]) => [lat!, lon!] as L.LatLngExpression),
    );
  } catch {
    return null;
  }
}

function addPolygonLayer(
  group: L.LayerGroup,
  geometry: ReportPolygonGeoJson | null,
  pathOptions: L.PathOptions,
) {
  if (!geometry) return;
  const latlngs = polygonLatLngs(geometry);
  if (!latlngs) return;
  L.polygon(latlngs, pathOptions).addTo(group);
}

/**
 * Report map using Leaflet (BSD-2-Clause) directly — no react-leaflet
 * (Hippocratic-2.1) wrapper.
 */
export default function ReportMapInner({
  location,
  floodZoneGeometry,
  parcelGeometry,
  evacZoneGeometry,
  wetlandGeometry,
  fitParcelGeometry,
  fitFloodGeometry,
}: ReportMapInnerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlaysRef = useRef<L.LayerGroup | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [tilesFailed, setTilesFailed] = useState(false);

  // Create map once.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      scrollWheelZoom: true,
    }).setView([location.lat, location.lon], 17);

    L.tileLayer(mapTileUrl(), {
      attribution: mapTileAttribution(),
    }).addTo(map);

    const overlays = L.layerGroup().addTo(map);
    overlaysRef.current = overlays;
    markerRef.current = L.marker([location.lat, location.lon], {
      icon: pinIcon,
    }).addTo(map);
    mapRef.current = map;

    const invalidate = () => map.invalidateSize();
    invalidate();
    const sizeTimer = window.setTimeout(invalidate, 100);

    const tileTimer = window.setTimeout(() => {
      const loaded = map
        .getContainer()
        .querySelectorAll(".leaflet-tile-loaded").length;
      if (loaded === 0) setTilesFailed(true);
    }, 8000);

    return () => {
      window.clearTimeout(sizeTimer);
      window.clearTimeout(tileTimer);
      map.remove();
      mapRef.current = null;
      overlaysRef.current = null;
      markerRef.current = null;
    };
    // Map shell is created once; location / overlays update in later effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only
  }, []);

  // Fit bounds from stable framing geometries + pin.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const points: L.LatLngExpression[] = [[location.lat, location.lon]];
    collectPoints(fitParcelGeometry, points);
    if (!fitParcelGeometry) collectPoints(fitFloodGeometry, points);

    if (points.length === 1) {
      map.setView(points[0]!, 17);
    } else {
      map.fitBounds(L.latLngBounds(points), {
        padding: [28, 28],
        maxZoom: fitParcelGeometry ? 18 : 16,
      });
    }
  }, [location, fitParcelGeometry, fitFloodGeometry]);

  // Sync marker + overlay polygons when toggles / data change.
  useEffect(() => {
    const map = mapRef.current;
    const overlays = overlaysRef.current;
    if (!map || !overlays) return;

    overlays.clearLayers();
    addPolygonLayer(overlays, evacZoneGeometry, {
      color: "#1d4ed8",
      weight: 1.5,
      fillColor: "#3b82f6",
      fillOpacity: 0.18,
    });
    addPolygonLayer(overlays, wetlandGeometry, {
      color: "#166534",
      weight: 1.5,
      fillColor: "#22c55e",
      fillOpacity: 0.22,
    });
    addPolygonLayer(overlays, floodZoneGeometry, {
      color: "#b45309",
      weight: 1.5,
      fillColor: "#f59e0b",
      fillOpacity: 0.28,
    });
    addPolygonLayer(overlays, parcelGeometry, {
      color: "#0f766e",
      weight: 2.5,
      fillColor: "#0f766e",
      fillOpacity: 0.08,
    });

    if (markerRef.current) {
      markerRef.current.setLatLng([location.lat, location.lon]);
    } else {
      markerRef.current = L.marker([location.lat, location.lon], {
        icon: pinIcon,
      }).addTo(map);
    }
  }, [
    location,
    floodZoneGeometry,
    parcelGeometry,
    evacZoneGeometry,
    wetlandGeometry,
  ]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{ height: "100%", minHeight: 280 }}
      />
      {tilesFailed ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] bg-background/90 px-3 py-2 text-center text-[11px] text-muted">
          Basemap tiles blocked or unreachable — pin and outlines may still
          show. Try another network or set{" "}
          <code className="text-foreground">NEXT_PUBLIC_MAP_TILE_URL</code>.
        </div>
      ) : null}
    </div>
  );
}
