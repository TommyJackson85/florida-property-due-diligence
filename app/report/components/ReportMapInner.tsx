"use client";

import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  Polygon,
  TileLayer,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import type { FloodZoneGeoJson, ReportLocation } from "@/lib/types/report";
import { mapTileAttribution, mapTileUrl } from "@/lib/map/tiles";
import "leaflet/dist/leaflet.css";

type ReportMapInnerProps = {
  location: ReportLocation;
  floodZoneGeometry: FloodZoneGeoJson | null;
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

function FitBounds({
  location,
  floodZoneGeometry,
}: ReportMapInnerProps) {
  const map = useMap();

  useEffect(() => {
    // Leaflet often mounts before the flex/height layout settles.
    const invalidate = () => map.invalidateSize();
    invalidate();
    const t = window.setTimeout(invalidate, 100);

    const points: L.LatLngExpression[] = [[location.lat, location.lon]];
    try {
      if (floodZoneGeometry?.type === "Polygon") {
        for (const ring of floodZoneGeometry.coordinates as number[][][]) {
          for (const [lon, lat] of ring) {
            if (lat != null && lon != null) points.push([lat, lon]);
          }
        }
      } else if (floodZoneGeometry?.type === "MultiPolygon") {
        for (const poly of floodZoneGeometry.coordinates as number[][][][]) {
          for (const ring of poly) {
            for (const [lon, lat] of ring) {
              if (lat != null && lon != null) points.push([lat, lon]);
            }
          }
        }
      }
    } catch {
      // Bad geometry: keep pin-only view.
    }

    if (points.length === 1) {
      map.setView(points[0]!, 15);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 16 });
    }

    return () => window.clearTimeout(t);
  }, [map, location, floodZoneGeometry]);

  return null;
}

/** Banner only if no loaded tile is present after a short wait. */
function TileLoadGuard({ onFailed }: { onFailed: () => void }) {
  const map = useMap();
  const failedRef = useRef(onFailed);
  failedRef.current = onFailed;

  useEffect(() => {
    const t = window.setTimeout(() => {
      const loaded = map
        .getContainer()
        .querySelectorAll(".leaflet-tile-loaded").length;
      if (loaded === 0) failedRef.current();
    }, 8000);
    return () => window.clearTimeout(t);
  }, [map]);

  return null;
}

function polygonPositions(
  geometry: FloodZoneGeoJson,
): L.LatLngExpression[] | L.LatLngExpression[][] | null {
  try {
    if (geometry.type === "Polygon") {
      const rings = geometry.coordinates as number[][][];
      return rings.map((ring) =>
        ring.map(([lon, lat]) => [lat!, lon!] as L.LatLngExpression),
      );
    }
    // MultiPolygon: first polygon only for Leaflet Polygon simplicity.
    const polys = geometry.coordinates as number[][][][];
    const first = polys[0] ?? [];
    return first.map((ring) =>
      ring.map(([lon, lat]) => [lat!, lon!] as L.LatLngExpression),
    );
  } catch {
    return null;
  }
}

export default function ReportMapInner({
  location,
  floodZoneGeometry,
}: ReportMapInnerProps) {
  const center: L.LatLngExpression = [location.lat, location.lon];
  const [tilesFailed, setTilesFailed] = useState(false);
  const positions =
    floodZoneGeometry != null ? polygonPositions(floodZoneGeometry) : null;

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center}
        zoom={15}
        scrollWheelZoom
        className="h-full w-full"
        style={{ height: "100%", minHeight: 280 }}
      >
        <TileLayer
          attribution={mapTileAttribution()}
          url={mapTileUrl()}
        />
        <TileLoadGuard onFailed={() => setTilesFailed(true)} />
        <FitBounds
          location={location}
          floodZoneGeometry={floodZoneGeometry}
        />
        {positions ? (
          <Polygon
            positions={positions}
            pathOptions={{
              color: "#b45309",
              weight: 1.5,
              fillColor: "#f59e0b",
              fillOpacity: 0.28,
            }}
          />
        ) : null}
        <Marker position={center} icon={pinIcon} />
      </MapContainer>
      {tilesFailed ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[500] bg-background/90 px-3 py-2 text-center text-[11px] text-muted">
          Basemap tiles blocked or unreachable — pin and flood outline may still
          show. Try another network or set{" "}
          <code className="text-foreground">NEXT_PUBLIC_MAP_TILE_URL</code>.
        </div>
      ) : null}
    </div>
  );
}
