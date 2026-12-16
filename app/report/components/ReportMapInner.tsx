"use client";

import { useEffect } from "react";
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
    const points: L.LatLngExpression[] = [[location.lat, location.lon]];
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

    if (points.length === 1) {
      map.setView(points[0]!, 15);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [24, 24], maxZoom: 16 });
  }, [map, location, floodZoneGeometry]);

  return null;
}

function polygonPositions(
  geometry: FloodZoneGeoJson,
): L.LatLngExpression[] | L.LatLngExpression[][] {
  if (geometry.type === "Polygon") {
    const rings = geometry.coordinates as number[][][];
    return rings.map((ring) =>
      ring.map(([lon, lat]) => [lat!, lon!] as L.LatLngExpression),
    );
  }
  // MultiPolygon: flatten first polygon only for Leaflet Polygon simplicity,
  // or render multiple — use first exterior set of rings.
  const polys = geometry.coordinates as number[][][][];
  const first = polys[0] ?? [];
  return first.map((ring) =>
    ring.map(([lon, lat]) => [lat!, lon!] as L.LatLngExpression),
  );
}

export default function ReportMapInner({
  location,
  floodZoneGeometry,
}: ReportMapInnerProps) {
  const center: L.LatLngExpression = [location.lat, location.lon];

  return (
    <MapContainer
      center={center}
      zoom={15}
      scrollWheelZoom
      className="h-full w-full rounded-md"
      style={{ minHeight: 220 }}
    >
      <TileLayer
        attribution={mapTileAttribution()}
        url={mapTileUrl()}
      />
      <FitBounds
        location={location}
        floodZoneGeometry={floodZoneGeometry}
      />
      {floodZoneGeometry ? (
        <Polygon
          positions={polygonPositions(floodZoneGeometry)}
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
  );
}
