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

function FitBounds({
  location,
  fitParcelGeometry,
  fitFloodGeometry,
}: {
  location: ReportLocation;
  fitParcelGeometry: ReportPolygonGeoJson | null;
  fitFloodGeometry: ReportPolygonGeoJson | null;
}) {
  const map = useMap();

  useEffect(() => {
    const invalidate = () => map.invalidateSize();
    invalidate();
    const t = window.setTimeout(invalidate, 100);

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

    return () => window.clearTimeout(t);
  }, [map, location, fitParcelGeometry, fitFloodGeometry]);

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
  geometry: ReportPolygonGeoJson,
): L.LatLngExpression[] | L.LatLngExpression[][] | null {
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

export default function ReportMapInner({
  location,
  floodZoneGeometry,
  parcelGeometry,
  evacZoneGeometry,
  wetlandGeometry,
  fitParcelGeometry,
  fitFloodGeometry,
}: ReportMapInnerProps) {
  const center: L.LatLngExpression = [location.lat, location.lon];
  const [tilesFailed, setTilesFailed] = useState(false);
  const floodPositions =
    floodZoneGeometry != null ? polygonPositions(floodZoneGeometry) : null;
  const parcelPositions =
    parcelGeometry != null ? polygonPositions(parcelGeometry) : null;
  const evacPositions =
    evacZoneGeometry != null ? polygonPositions(evacZoneGeometry) : null;
  const wetlandPositions =
    wetlandGeometry != null ? polygonPositions(wetlandGeometry) : null;

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={center}
        zoom={17}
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
          fitParcelGeometry={fitParcelGeometry}
          fitFloodGeometry={fitFloodGeometry}
        />
        {evacPositions ? (
          <Polygon
            positions={evacPositions}
            pathOptions={{
              color: "#1d4ed8",
              weight: 1.5,
              fillColor: "#3b82f6",
              fillOpacity: 0.18,
            }}
          />
        ) : null}
        {wetlandPositions ? (
          <Polygon
            positions={wetlandPositions}
            pathOptions={{
              color: "#166534",
              weight: 1.5,
              fillColor: "#22c55e",
              fillOpacity: 0.22,
            }}
          />
        ) : null}
        {floodPositions ? (
          <Polygon
            positions={floodPositions}
            pathOptions={{
              color: "#b45309",
              weight: 1.5,
              fillColor: "#f59e0b",
              fillOpacity: 0.28,
            }}
          />
        ) : null}
        {parcelPositions ? (
          <Polygon
            positions={parcelPositions}
            pathOptions={{
              color: "#0f766e",
              weight: 2.5,
              fillColor: "#0f766e",
              fillOpacity: 0.08,
            }}
          />
        ) : null}
        <Marker position={center} icon={pinIcon} />
      </MapContainer>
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
