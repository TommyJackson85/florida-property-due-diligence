"use client";

import { FormEvent, useState } from "react";
import type { CheckError, CheckSuccess } from "./api/check/route";

type ResultState = CheckSuccess | null;

function formatRetrievedAt(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(iso)) + " UTC"
    );
  } catch {
    return iso;
  }
}

function formatSqFt(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatAcres(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: value >= 10 ? 1 : 2,
  }).format(value);
}

export default function Home() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResultState>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });

      const data = (await response.json()) as CheckSuccess | CheckError;

      if (!response.ok || "error" in data) {
        setError(
          "error" in data
            ? data.error
            : "Something went wrong while checking this address.",
        );
        return;
      }

      setResult(data);
    } catch {
      setError(
        "We couldn't complete the check. Please check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida Property Due Diligence
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Property check
      </h1>
      <p className="mt-3 max-w-lg text-base text-muted">
        Enter a US street address to see flood, parcel, evacuation, wind,
        contamination, sinkhole, wetlands, CCCL, storm surge, and land use
        context when available.
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-foreground">
            Address
          </span>
          <input
            type="text"
            name="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. 1600 E Sunrise Blvd, Fort Lauderdale, FL"
            autoComplete="street-address"
            required
            className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
        </label>
        <button
          type="submit"
          disabled={loading || !address.trim()}
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Checking…" : "Check"}
        </button>
      </form>

      {loading && (
        <p className="animate-pulse-soft mt-6 text-sm text-muted">
          Looking up address, flood, parcel, evacuation, wind, contamination,
          sinkhole, wetlands, CCCL, storm surge, and land use data…
        </p>
      )}

      {error && (
        <div
          className="animate-fade-up mt-6 rounded-md border border-danger/30 bg-panel px-4 py-3 text-sm text-danger"
          role="alert"
        >
          {error}
        </div>
      )}

      {result && (
        <article className="animate-fade-up mt-6 rounded-md border border-border bg-panel p-5 shadow-sm">
          <h2
            className="text-lg font-semibold text-foreground"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            Result
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-muted">Matched address</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {result.address}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-muted">Latitude</dt>
                <dd className="mt-0.5 font-medium">{result.lat.toFixed(6)}</dd>
              </div>
              <div>
                <dt className="text-muted">Longitude</dt>
                <dd className="mt-0.5 font-medium">{result.lon.toFixed(6)}</dd>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Flood hazard
              </h3>
              <div className="space-y-3">
                <div>
                  <dt className="text-muted">Flood zone</dt>
                  <dd className="mt-0.5 text-base font-semibold tracking-wide">
                    {result.floodZone}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Special Flood Hazard Area</dt>
                  <dd
                    className={`mt-0.5 font-semibold ${
                      result.inSpecialFloodHazardArea
                        ? "text-danger"
                        : "text-ok"
                    }`}
                  >
                    {result.inSpecialFloodHazardArea ? "Yes" : "No"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Source</dt>
                  <dd className="mt-0.5 font-medium">{result.source}</dd>
                </div>
                <div>
                  <dt className="text-muted">Retrieved</dt>
                  <dd className="mt-0.5 font-medium">
                    {formatRetrievedAt(result.retrievedAt)}
                  </dd>
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Parcel
              </h3>
              {result.parcel ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">Parcel ID</dt>
                    <dd className="mt-0.5 font-semibold tracking-wide">
                      {result.parcel.parcelId}
                    </dd>
                  </div>
                  {result.parcel.ownerName && (
                    <div>
                      <dt className="text-muted">Owner</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.parcel.ownerName}
                      </dd>
                    </div>
                  )}
                  {(result.parcel.physicalAddress || result.parcel.city) && (
                    <div>
                      <dt className="text-muted">Site address</dt>
                      <dd className="mt-0.5 font-medium">
                        {[result.parcel.physicalAddress, result.parcel.city]
                          .filter(Boolean)
                          .join(", ")}
                      </dd>
                    </div>
                  )}
                  {result.parcel.county && (
                    <div>
                      <dt className="text-muted">County</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.parcel.county}
                      </dd>
                    </div>
                  )}
                  {result.parcel.landSqFt != null && (
                    <div>
                      <dt className="text-muted">Land area</dt>
                      <dd className="mt-0.5 font-medium">
                        {formatSqFt(result.parcel.landSqFt)} sq ft
                      </dd>
                    </div>
                  )}
                  {result.parcel.dorUseCode && (
                    <div>
                      <dt className="text-muted">DOR use code</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.parcel.dorUseCode}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.parcel.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.parcel.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.parcelError ??
                    "No Florida parcel record was found for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Hurricane evacuation
              </h3>
              {result.evacuation ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">In evacuation zone</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.evacuation.inEvacuationZone
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.evacuation.inEvacuationZone ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.evacuation.zone && (
                    <div>
                      <dt className="text-muted">Zone</dt>
                      <dd className="mt-0.5 text-base font-semibold tracking-wide">
                        {result.evacuation.zone}
                      </dd>
                    </div>
                  )}
                  {result.evacuation.county && (
                    <div>
                      <dt className="text-muted">County</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.evacuation.county}
                      </dd>
                    </div>
                  )}
                  {result.evacuation.region && (
                    <div>
                      <dt className="text-muted">FDEM region</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.evacuation.region}
                      </dd>
                    </div>
                  )}
                  {result.evacuation.orderStatus && (
                    <div>
                      <dt className="text-muted">Current order status</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.evacuation.orderStatus}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.evacuation.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.evacuation.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.evacuationError ??
                    "Evacuation zone data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Wind design
              </h3>
              {result.wind ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">
                      Risk Category II ultimate wind speed
                    </dt>
                    <dd className="mt-0.5 text-base font-semibold tracking-wide">
                      {result.wind.riskCategoryIIWindMph} mph
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">High-Velocity Hurricane Zone</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.wind.inHighVelocityHurricaneZone
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.wind.inHighVelocityHurricaneZone ? "Yes" : "No"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Wind-borne debris region</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.wind.inWindBorneDebrisRegion
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.wind.inWindBorneDebrisRegion ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.wind.county && (
                    <div>
                      <dt className="text-muted">County</dt>
                      <dd className="mt-0.5 font-medium">{result.wind.county}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">Method</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.wind.method === "fbc-hvhz"
                        ? "FBC High-Velocity Hurricane Zone (statutory)"
                        : "Nearest ASCE 7-22 Cat II wind contour (approximate)"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">{result.wind.source}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.wind.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.windError ??
                    "Wind design data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Contamination / brownfields
              </h3>
              {result.contamination ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">
                      Cleanup sites within{" "}
                      {result.contamination.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.contamination.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.contamination.nearbyCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">In brownfield site</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.contamination.inBrownfieldSite
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.contamination.inBrownfieldSite ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.contamination.brownfieldSiteName && (
                    <div>
                      <dt className="text-muted">Brownfield site</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.contamination.brownfieldSiteName}
                      </dd>
                    </div>
                  )}
                  {result.contamination.brownfieldAreaName && (
                    <div>
                      <dt className="text-muted">Brownfield area</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.contamination.brownfieldAreaName}
                      </dd>
                    </div>
                  )}
                  {result.contamination.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest sites
                        {result.contamination.nearbyCount >
                        result.contamination.nearest.length
                          ? ` (showing ${result.contamination.nearest.length} of ${result.contamination.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.contamination.nearest.map((site) => (
                            <li
                              key={`${site.name}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.status ? ` · ${site.status}` : ""}
                                {site.category ? ` · ${site.category}` : ""}
                              </p>
                              {(site.address || site.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[site.address, site.city]
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.contamination.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.contamination.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.contaminationError ??
                    "Contamination data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Sinkhole / subsidence
              </h3>
              {result.sinkhole ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">
                      Reported incidents within{" "}
                      {result.sinkhole.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.sinkhole.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.sinkhole.nearbyCount}
                    </dd>
                  </div>
                  {result.sinkhole.sinkholeTypeArea && (
                    <div>
                      <dt className="text-muted">FGS sinkhole type area</dt>
                      <dd className="mt-0.5 font-semibold tracking-wide">
                        {result.sinkhole.sinkholeTypeArea}
                      </dd>
                    </div>
                  )}
                  {result.sinkhole.sinkholeTypeSummary && (
                    <div>
                      <dt className="text-muted">Cover summary</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.sinkhole.sinkholeTypeSummary}
                      </dd>
                    </div>
                  )}
                  {result.sinkhole.sinkholeTypeDetail && (
                    <div>
                      <dt className="text-muted">Area detail</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.sinkhole.sinkholeTypeDetail}
                      </dd>
                    </div>
                  )}
                  {result.sinkhole.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest reports
                        {result.sinkhole.nearbyCount >
                        result.sinkhole.nearest.length
                          ? ` (showing ${result.sinkhole.nearest.length} of ${result.sinkhole.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.sinkhole.nearest.map((incident) => (
                            <li
                              key={`${incident.referenceNumber}-${incident.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {incident.referenceNumber}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {incident.distanceMiles.toFixed(3)} mi
                                {incident.verifiedSinkhole
                                  ? ` · verified sinkhole: ${incident.verifiedSinkhole}`
                                  : ""}
                                {incident.eventDate
                                  ? ` · ${incident.eventDate}`
                                  : ""}
                              </p>
                              {(incident.county || incident.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[incident.city, incident.county]
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                              {(incident.lengthFt != null ||
                                incident.widthFt != null ||
                                incident.depthFt != null) && (
                                <p className="mt-0.5 text-muted">
                                  {[
                                    incident.lengthFt != null
                                      ? `L ${incident.lengthFt} ft`
                                      : null,
                                    incident.widthFt != null
                                      ? `W ${incident.widthFt} ft`
                                      : null,
                                    incident.depthFt != null
                                      ? `D ${incident.depthFt} ft`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.sinkhole.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.sinkhole.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.sinkholeError ??
                    "Sinkhole / subsidence data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Wetlands (NWI)
              </h3>
              {result.wetlands ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">In mapped wetland</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.wetlands.inWetland ? "text-danger" : "text-ok"
                      }`}
                    >
                      {result.wetlands.inWetland ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.wetlands.wetlandType && (
                    <div>
                      <dt className="text-muted">Wetland type</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.wetlands.wetlandType}
                      </dd>
                    </div>
                  )}
                  {result.wetlands.attribute && (
                    <div>
                      <dt className="text-muted">NWI attribute</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.wetlands.attribute}
                      </dd>
                    </div>
                  )}
                  {result.wetlands.acres != null && (
                    <div>
                      <dt className="text-muted">Mapped polygon acres</dt>
                      <dd className="mt-0.5 font-medium">
                        {formatAcres(result.wetlands.acres)}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Wetlands within {result.wetlands.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.wetlands.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.wetlands.nearbyCount}
                    </dd>
                  </div>
                  {result.wetlands.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest wetlands
                        {result.wetlands.nearbyCount >
                        result.wetlands.nearest.length
                          ? ` (showing ${result.wetlands.nearest.length} of ${result.wetlands.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.wetlands.nearest.map((wetland) => (
                            <li
                              key={`${wetland.attribute}-${wetland.distanceMiles}-${wetland.acres}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {wetland.wetlandType}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {wetland.distanceMiles.toFixed(3)} mi
                                {wetland.attribute
                                  ? ` · ${wetland.attribute}`
                                  : ""}
                                {wetland.acres != null
                                  ? ` · ${formatAcres(wetland.acres)} acres`
                                  : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.wetlands.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.wetlands.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.wetlandsError ??
                    "Wetlands data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Coastal Construction Control Line
              </h3>
              {result.cccl ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">
                      Within {result.cccl.searchRadiusMiles} mi of CCCL
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.cccl.nearCccl ? "text-danger" : "text-ok"
                      }`}
                    >
                      {result.cccl.nearCccl ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.cccl.nearestDistanceMiles != null && (
                    <div>
                      <dt className="text-muted">Nearest CCCL distance</dt>
                      <dd className="mt-0.5 font-semibold tracking-wide">
                        {result.cccl.nearestDistanceMiles.toFixed(3)} mi
                      </dd>
                    </div>
                  )}
                  {result.cccl.county && (
                    <div>
                      <dt className="text-muted">CCCL county</dt>
                      <dd className="mt-0.5 font-medium">{result.cccl.county}</dd>
                    </div>
                  )}
                  {result.cccl.establishedYear && (
                    <div>
                      <dt className="text-muted">CCCL established</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.cccl.establishedYear}
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    The CCCL is a jurisdictional line (landward limit of FDEP
                    coastal construction authority). Proximity is shown; seaward
                    vs landward side is not determined here.
                  </p>
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">{result.cccl.source}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.cccl.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.ccclError ??
                    "Coastal construction control line data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Storm surge
              </h3>
              {result.surge ? (
                <div className="space-y-3">
                  <div>
                    <dt className="text-muted">In storm surge zone</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.surge.inStormSurgeZone
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.surge.inStormSurgeZone ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.surge.categoryLabel && (
                    <div>
                      <dt className="text-muted">Surge category</dt>
                      <dd className="mt-0.5 text-base font-semibold tracking-wide">
                        {result.surge.categoryLabel}
                      </dd>
                    </div>
                  )}
                  {result.surge.county && (
                    <div>
                      <dt className="text-muted">County</dt>
                      <dd className="mt-0.5 font-medium">{result.surge.county}</dd>
                    </div>
                  )}
                  {result.surge.region && (
                    <div>
                      <dt className="text-muted">FDEM region</dt>
                      <dd className="mt-0.5 font-medium">{result.surge.region}</dd>
                    </div>
                  )}
                  {result.surge.countyZoneId && (
                    <div>
                      <dt className="text-muted">County surge zone ID</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.surge.countyZoneId}
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Based on FDEM/RPC SLOSH MOM surge zones. Category 1 is the
                    most frequently inundated band; Category 5 inundates only in
                    the strongest modeled storms.
                  </p>
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">{result.surge.source}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.surge.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.surgeError ??
                    "Storm surge zone data is unavailable for this location."}
                </p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Land use / land cover
              </h3>
              {result.landUse ? (
                <div className="space-y-3">
                  {result.landUse.description && (
                    <div>
                      <dt className="text-muted">FLUCCS description</dt>
                      <dd className="mt-0.5 text-base font-semibold">
                        {result.landUse.description}
                      </dd>
                    </div>
                  )}
                  {result.landUse.fluccsCode && (
                    <div>
                      <dt className="text-muted">FLUCCS code</dt>
                      <dd className="mt-0.5 font-semibold tracking-wide">
                        {result.landUse.fluccsCode}
                      </dd>
                    </div>
                  )}
                  {result.landUse.level1Description && (
                    <div>
                      <dt className="text-muted">Level 1</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.landUse.level1Description}
                        {result.landUse.level1Code
                          ? ` (${result.landUse.level1Code})`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {result.landUse.level2Description && (
                    <div>
                      <dt className="text-muted">Level 2</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.landUse.level2Description}
                        {result.landUse.level2Code
                          ? ` (${result.landUse.level2Code})`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {result.landUse.waterManagementDistrict && (
                    <div>
                      <dt className="text-muted">Water management district</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.landUse.waterManagementDistrict}
                      </dd>
                    </div>
                  )}
                  {result.landUse.landUseYear && (
                    <div>
                      <dt className="text-muted">Map year</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.landUse.landUseYear}
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Statewide FLUCCS land use / land cover mapping — not
                    municipal zoning or entitlement status.
                  </p>
                  <div>
                    <dt className="text-muted">Source</dt>
                    <dd className="mt-0.5 font-medium">
                      {result.landUse.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Retrieved</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatRetrievedAt(result.landUse.retrievedAt)}
                    </dd>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {result.landUseError ??
                    "Land use / land cover data is unavailable for this location."}
                </p>
              )}
            </div>
          </dl>
        </article>
      )}
    </div>
  );
}
