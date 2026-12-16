"use client";

import dynamic from "next/dynamic";
import type { FloodZoneGeoJson, ReportLocation } from "@/lib/types/report";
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
  floodZoneGeometry?: FloodZoneGeoJson | null;
};

/**
 * Small report map: geocode pin + optional FEMA zone outline.
 * Failures are contained — findings / outcome still render.
 */
export function ReportMap({
  location,
  floodZoneGeometry = null,
}: ReportMapProps) {
  return (
    <div className="mt-5 overflow-hidden rounded-md border border-border/80">
      <p className="border-b border-border/60 bg-background/40 px-3 py-1.5 text-xs text-muted">
        Map (illustrative) — pin at geocoded address
        {floodZoneGeometry
          ? "; amber fill is the FEMA flood hazard zone polygon at this point"
          : "; flood zone outline unavailable"}
        . Not a flood determination. Zoom / pan only.
      </p>
      <div className="h-[280px] w-full bg-[#dce3e8]">
        <MapErrorBoundary>
          <ReportMapInner
            location={location}
            floodZoneGeometry={floodZoneGeometry}
          />
        </MapErrorBoundary>
      </div>
    </div>
  );
}
