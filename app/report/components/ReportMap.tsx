"use client";

import dynamic from "next/dynamic";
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
};

/**
 * Small report map: geocode pin + optional parcel / FEMA zone outlines.
 * Failures are contained — findings / outcome still render.
 */
export function ReportMap({
  location,
  floodZoneGeometry = null,
  parcelGeometry = null,
}: ReportMapProps) {
  const captionParts = ["pin at geocoded address"];
  if (parcelGeometry) captionParts.push("teal outline is the DOR parcel");
  else captionParts.push("parcel outline unavailable");
  if (floodZoneGeometry) {
    captionParts.push(
      "amber fill is the FEMA flood hazard zone polygon at this point",
    );
  } else {
    captionParts.push("flood zone outline unavailable");
  }

  return (
    <div className="mt-5 overflow-hidden rounded-md border border-border/80">
      <p className="border-b border-border/60 bg-background/40 px-3 py-1.5 text-xs text-muted">
        Map (illustrative) — {captionParts.join("; ")}. Not a survey or flood
        determination. Zoom / pan only.
      </p>
      <div className="h-[280px] w-full bg-[#dce3e8]">
        <MapErrorBoundary>
          <ReportMapInner
            location={location}
            floodZoneGeometry={floodZoneGeometry}
            parcelGeometry={parcelGeometry}
          />
        </MapErrorBoundary>
      </div>
    </div>
  );
}
