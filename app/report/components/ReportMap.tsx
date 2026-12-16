"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { ReportLocation, ReportPolygonGeoJson } from "@/lib/types/report";
import { MapErrorBoundary } from "./MapErrorBoundary";

const ReportMapInner = dynamic(() => import("./ReportMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[280px] items-center justify-center rounded-md border border-border/70 bg-background/50 text-xs text-muted">
      Loading map…
    </div>
  ),
});

type ReportMapProps = {
  location: ReportLocation;
  floodZoneGeometry?: ReportPolygonGeoJson | null;
  parcelGeometry?: ReportPolygonGeoJson | null;
  evacZoneGeometry?: ReportPolygonGeoJson | null;
  wetlandGeometry?: ReportPolygonGeoJson | null;
};

type LayerKey = "parcel" | "flood" | "evac" | "wetland";

/**
 * Small report map: geocode pin + optional overlays with show/hide toggles.
 * Failures are contained — findings / outcome still render.
 */
export function ReportMap({
  location,
  floodZoneGeometry = null,
  parcelGeometry = null,
  evacZoneGeometry = null,
  wetlandGeometry = null,
}: ReportMapProps) {
  const [visible, setVisible] = useState<Record<LayerKey, boolean>>({
    parcel: true,
    flood: true,
    evac: false,
    wetland: false,
  });

  const layers: Array<{
    key: LayerKey;
    label: string;
    geometry: ReportPolygonGeoJson | null;
  }> = [
    { key: "parcel", label: "Parcel", geometry: parcelGeometry },
    { key: "flood", label: "Flood zone", geometry: floodZoneGeometry },
    { key: "evac", label: "Evac zone", geometry: evacZoneGeometry },
    { key: "wetland", label: "Wetlands", geometry: wetlandGeometry },
  ];
  const available = layers.filter((layer) => layer.geometry != null);

  return (
    <div className="mt-5 overflow-hidden rounded-md border border-border/80">
      <p className="border-b border-border/60 bg-background/40 px-3 py-1.5 text-xs text-muted">
        Map (illustrative) — pin at geocoded address; toggle overlays below.
        Not a survey, flood determination, or evacuation order. Zoom / pan
        only.
      </p>
      {available.length > 0 ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border/60 bg-background/20 px-3 py-2 text-xs text-foreground">
          {available.map((layer) => (
            <label
              key={layer.key}
              className="inline-flex cursor-pointer items-center gap-1.5"
            >
              <input
                type="checkbox"
                className="accent-accent"
                checked={visible[layer.key]}
                onChange={(event) =>
                  setVisible((prev) => ({
                    ...prev,
                    [layer.key]: event.target.checked,
                  }))
                }
              />
              <span>{layer.label}</span>
            </label>
          ))}
        </div>
      ) : null}
      <div className="h-[280px] w-full bg-[#dce3e8]">
        <MapErrorBoundary>
          <ReportMapInner
            location={location}
            floodZoneGeometry={
              visible.flood ? floodZoneGeometry : null
            }
            parcelGeometry={visible.parcel ? parcelGeometry : null}
            evacZoneGeometry={visible.evac ? evacZoneGeometry : null}
            wetlandGeometry={visible.wetland ? wetlandGeometry : null}
            fitParcelGeometry={parcelGeometry}
            fitFloodGeometry={floodZoneGeometry}
          />
        </MapErrorBoundary>
      </div>
    </div>
  );
}
