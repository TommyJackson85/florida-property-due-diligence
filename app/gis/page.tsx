"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import type { CheckError, CheckSuccess } from "@/app/api/check/route";
import { ResultSection } from "@/app/components/ResultSection";
import { RiskSummary } from "@/app/components/RiskSummary";
import {
  floodZoneNote,
  fluccsLevel1Note,
  surgeCategoryNote,
} from "@/lib/glossaries";
import { buildRiskSummary, sectionDefaultOpen } from "@/lib/risk-summary";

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

function SourceRows({
  source,
  retrievedAt,
}: {
  source: string;
  retrievedAt: string;
}) {
  return (
    <>
      <div>
        <dt className="text-muted">Source</dt>
        <dd className="mt-0.5 font-medium">{source}</dd>
      </div>
      <div>
        <dt className="text-muted">Retrieved</dt>
        <dd className="mt-0.5 font-medium">{formatRetrievedAt(retrievedAt)}</dd>
      </div>
    </>
  );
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

  const summaryItems = result ? buildRiskSummary(result) : [];
  const floodNote = result ? floodZoneNote(result.floodZone) : null;
  const surgeNote = result?.surge
    ? surgeCategoryNote(result.surge.category)
    : null;
  const landUseNote = result?.landUse
    ? fluccsLevel1Note(result.landUse.level1Code)
    : null;

  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida Property Due Diligence
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Property GIS check
      </h1>
      <p className="mt-3 max-w-lg text-base text-muted">
        Layer-by-layer Florida GIS scan across flood, parcel, storm, sea level
        rise, environmental, and land-use sources. For condo flip screening with
        continue / hold / pass, use the condo screening report.
      </p>
      <p className="mt-2 text-sm">
        <Link
          href="/"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          ← Condo screening
        </Link>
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
          Looking up public hazard and property layers…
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

            <RiskSummary items={summaryItems} />

            <ResultSection
              title="Flood hazard"
              badge={
                result.inSpecialFloodHazardArea
                  ? `SFHA · ${result.floodZone}`
                  : result.floodZone
              }
              tone={result.inSpecialFloodHazardArea ? "attention" : "ok"}
              defaultOpen={sectionDefaultOpen(result, "flood")}
            >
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
                    result.inSpecialFloodHazardArea ? "text-danger" : "text-ok"
                  }`}
                >
                  {result.inSpecialFloodHazardArea ? "Yes" : "No"}
                </dd>
              </div>
              {floodNote && <p className="text-xs text-muted">{floodNote}</p>}
              <SourceRows
                source={result.source}
                retrievedAt={result.retrievedAt}
              />
            </ResultSection>

            <ResultSection
              title="Parcel"
              badge={result.parcel?.parcelId ?? "Unavailable"}
              tone={result.parcel ? "neutral" : "neutral"}
              defaultOpen={sectionDefaultOpen(result, "parcel")}
            >
              {result.parcel ? (
                <>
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
                  <SourceRows
                    source={result.parcel.source}
                    retrievedAt={result.parcel.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.parcelError ??
                    "No Florida parcel record was found for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Hurricane evacuation"
              badge={
                result.evacuation?.inEvacuationZone
                  ? `Zone ${result.evacuation.zone ?? "yes"}`
                  : result.evacuation
                    ? "Not in zone"
                    : "Unavailable"
              }
              tone={
                result.evacuation?.inEvacuationZone ? "attention" : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "evac")}
            >
              {result.evacuation ? (
                <>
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
                  <SourceRows
                    source={result.evacuation.source}
                    retrievedAt={result.evacuation.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.evacuationError ??
                    "Evacuation zone data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Wind design"
              badge={
                result.wind
                  ? `${result.wind.riskCategoryIIWindMph} mph`
                  : "Unavailable"
              }
              tone={
                result.wind?.inHighVelocityHurricaneZone ||
                result.wind?.inWindBorneDebrisRegion
                  ? "attention"
                  : "neutral"
              }
              defaultOpen={sectionDefaultOpen(result, "wind")}
            >
              {result.wind ? (
                <>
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
                  <SourceRows
                    source={result.wind.source}
                    retrievedAt={result.wind.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.windError ??
                    "Wind design data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Contamination / brownfields"
              badge={
                result.contamination
                  ? result.contamination.inBrownfieldSite
                    ? "Brownfield"
                    : `${result.contamination.nearbyCount} nearby`
                  : "Unavailable"
              }
              tone={
                result.contamination?.inBrownfieldSite ||
                (result.contamination?.nearbyCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "contamination")}
            >
              {result.contamination ? (
                <>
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
                  <SourceRows
                    source={result.contamination.source}
                    retrievedAt={result.contamination.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.contaminationError ??
                    "Contamination data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Sinkhole / subsidence"
              badge={
                result.sinkhole
                  ? `${result.sinkhole.nearbyCount} nearby`
                  : "Unavailable"
              }
              tone={
                (result.sinkhole?.nearbyCount ?? 0) > 0 ? "attention" : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "sinkhole")}
            >
              {result.sinkhole ? (
                <>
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
                  <SourceRows
                    source={result.sinkhole.source}
                    retrievedAt={result.sinkhole.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.sinkholeError ??
                    "Sinkhole / subsidence data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Wetlands (NWI)"
              badge={
                result.wetlands?.inWetland
                  ? "In wetland"
                  : result.wetlands
                    ? `${result.wetlands.nearbyCount} nearby`
                    : "Unavailable"
              }
              tone={result.wetlands?.inWetland ? "attention" : "neutral"}
              defaultOpen={sectionDefaultOpen(result, "wetlands")}
            >
              {result.wetlands ? (
                <>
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
                  <SourceRows
                    source={result.wetlands.source}
                    retrievedAt={result.wetlands.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.wetlandsError ??
                    "Wetlands data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Coastal Construction Control Line"
              badge={
                result.cccl?.nearCccl
                  ? `${result.cccl.nearestDistanceMiles?.toFixed(2)} mi`
                  : result.cccl
                    ? "Not nearby"
                    : "Unavailable"
              }
              tone={result.cccl?.nearCccl ? "attention" : "ok"}
              defaultOpen={sectionDefaultOpen(result, "cccl")}
            >
              {result.cccl ? (
                <>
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
                  <SourceRows
                    source={result.cccl.source}
                    retrievedAt={result.cccl.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.ccclError ??
                    "Coastal construction control line data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Storm surge"
              badge={
                result.surge?.inStormSurgeZone
                  ? result.surge.categoryLabel ?? "In zone"
                  : result.surge
                    ? "Not in zone"
                    : "Unavailable"
              }
              tone={result.surge?.inStormSurgeZone ? "attention" : "ok"}
              defaultOpen={sectionDefaultOpen(result, "surge")}
            >
              {result.surge ? (
                <>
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
                  {surgeNote && <p className="text-xs text-muted">{surgeNote}</p>}
                  <SourceRows
                    source={result.surge.source}
                    retrievedAt={result.surge.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.surgeError ??
                    "Storm surge zone data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Land use / land cover"
              badge={result.landUse?.description ?? "Unavailable"}
              tone="neutral"
              defaultOpen={sectionDefaultOpen(result, "landuse")}
            >
              {result.landUse ? (
                <>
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
                  {landUseNote && (
                    <p className="text-xs text-muted">{landUseNote}</p>
                  )}
                  <p className="text-xs text-muted">
                    Statewide FLUCCS land use / land cover mapping — not
                    municipal zoning or entitlement status.
                  </p>
                  <SourceRows
                    source={result.landUse.source}
                    retrievedAt={result.landUse.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.landUseError ??
                    "Land use / land cover data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Sea level rise"
              badge={
                result.seaLevelRise?.lowestInundationFeet != null
                  ? `From ${result.seaLevelRise.lowestInundationFeet} ft`
                  : result.seaLevelRise
                    ? "Not at 1–6 ft"
                    : "Unavailable"
              }
              tone={
                result.seaLevelRise?.lowestInundationFeet != null
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "slr")}
            >
              {result.seaLevelRise ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Lowest screened SLR that inundates
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.seaLevelRise.lowestInundationFeet != null
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.seaLevelRise.lowestInundationFeet != null
                        ? `${result.seaLevelRise.lowestInundationFeet} ft above MHHW`
                        : "None at 1, 2, 3, or 6 ft"}
                    </dd>
                  </div>
                  {result.seaLevelRise.lowestInundationDepth && (
                    <div>
                      <dt className="text-muted">Depth at that scenario</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.seaLevelRise.lowestInundationDepth}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="mb-1.5 text-muted">
                      Scenario depths (feet above MHHW)
                    </dt>
                    <dd>
                      <ul className="space-y-2">
                        {result.seaLevelRise.scenarios.map((scenario) => (
                          <li
                            key={scenario.feet}
                            className="rounded-md border border-border/70 px-3 py-2"
                          >
                            <p className="font-medium text-foreground">
                              {scenario.feet} ft
                            </p>
                            <p
                              className={`mt-0.5 ${
                                scenario.inundated ? "text-danger" : "text-ok"
                              }`}
                            >
                              {scenario.depthDescription ??
                                (scenario.inundated
                                  ? "Inundated"
                                  : "No flooding")}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                  <p className="text-xs text-muted">
                    NOAA Sea Level Rise Viewer screening rasters (2022) via UF
                    GeoPlan/FGDL. Shows potential inundation at highest tides
                    for fixed rise amounts above MHHW — not a forecast year and
                    not site-survey accurate.
                  </p>
                  <SourceRows
                    source={result.seaLevelRise.source}
                    retrievedAt={result.seaLevelRise.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.seaLevelRiseError ??
                    "Sea level rise data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Conservation / state lands"
              badge={
                result.conservation?.inConservationOwnedLand
                  ? "In conservation land"
                  : result.conservation?.inConservationEasement
                    ? "In easement"
                    : result.conservation?.inStateOwnedLand
                      ? "State-owned"
                      : result.conservation
                        ? `${result.conservation.nearbyCount} nearby`
                        : "Unavailable"
              }
              tone={
                result.conservation?.inConservationOwnedLand ||
                result.conservation?.inConservationEasement ||
                result.conservation?.inStateOwnedLand
                  ? "attention"
                  : "neutral"
              }
              defaultOpen={sectionDefaultOpen(result, "conservation")}
            >
              {result.conservation ? (
                <>
                  <div>
                    <dt className="text-muted">In conservation owned land</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.conservation.inConservationOwnedLand
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.conservation.inConservationOwnedLand
                        ? "Yes"
                        : "No"}
                    </dd>
                  </div>
                  {result.conservation.conservationSiteName && (
                    <div>
                      <dt className="text-muted">Site / project</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.conservation.conservationSiteName}
                      </dd>
                    </div>
                  )}
                  {result.conservation.managingAgency && (
                    <div>
                      <dt className="text-muted">Managing agency</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.managingAgency}
                      </dd>
                    </div>
                  )}
                  {result.conservation.ownerType && (
                    <div>
                      <dt className="text-muted">Owner type</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.ownerType}
                      </dd>
                    </div>
                  )}
                  {result.conservation.acres != null && (
                    <div>
                      <dt className="text-muted">Mapped acres</dt>
                      <dd className="mt-0.5 font-medium">
                        {formatAcres(result.conservation.acres)}
                      </dd>
                    </div>
                  )}
                  {result.conservation.publicAccess && (
                    <div>
                      <dt className="text-muted">Public access</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.publicAccess}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">In conservation easement</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.conservation.inConservationEasement
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.conservation.inConservationEasement
                        ? "Yes"
                        : "No"}
                    </dd>
                  </div>
                  {result.conservation.easementName && (
                    <div>
                      <dt className="text-muted">Easement location</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.easementName}
                      </dd>
                    </div>
                  )}
                  {result.conservation.easementAgency && (
                    <div>
                      <dt className="text-muted">Easement agency</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.easementAgency}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">On state-owned land</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.conservation.inStateOwnedLand
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.conservation.inStateOwnedLand ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.conservation.stateOwnedProjectName && (
                    <div>
                      <dt className="text-muted">State land project</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.stateOwnedProjectName}
                      </dd>
                    </div>
                  )}
                  {result.conservation.stateOwnedManagingAgency && (
                    <div>
                      <dt className="text-muted">State land managing agency</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.conservation.stateOwnedManagingAgency}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Conservation owned lands within{" "}
                      {result.conservation.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.conservation.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.conservation.nearbyCount}
                    </dd>
                  </div>
                  {result.conservation.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest conservation lands
                        {result.conservation.nearbyCount >
                        result.conservation.nearest.length
                          ? ` (showing ${result.conservation.nearest.length} of ${result.conservation.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.conservation.nearest.map((site) => (
                            <li
                              key={`${site.name}-${site.agency}-${site.distanceMiles}-${site.acres}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.agency ? ` · ${site.agency}` : ""}
                                {site.ownerType ? ` · ${site.ownerType}` : ""}
                                {site.acres != null
                                  ? ` · ${formatAcres(site.acres)} acres`
                                  : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP FL-SOLARIS / CLEAR conservation owned lands,
                    conservation easements, and state-owned lands inventory —
                    screening only, not a title or encumbrance search.
                  </p>
                  <SourceRows
                    source={result.conservation.source}
                    retrievedAt={result.conservation.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.conservationError ??
                    "Conservation / state lands data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Outstanding Florida Waters"
              badge={
                result.ofw?.inOutstandingFloridaWater
                  ? "In OFW"
                  : result.ofw
                    ? `${result.ofw.nearbyCount} nearby`
                    : "Unavailable"
              }
              tone={
                result.ofw?.inOutstandingFloridaWater ? "attention" : "neutral"
              }
              defaultOpen={sectionDefaultOpen(result, "ofw")}
            >
              {result.ofw ? (
                <>
                  <div>
                    <dt className="text-muted">In Outstanding Florida Water</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.ofw.inOutstandingFloridaWater
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.ofw.inOutstandingFloridaWater ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.ofw.name && (
                    <div>
                      <dt className="text-muted">Waterbody / area</dt>
                      <dd className="mt-0.5 font-semibold">{result.ofw.name}</dd>
                    </div>
                  )}
                  {result.ofw.altName && (
                    <div>
                      <dt className="text-muted">Alternate name</dt>
                      <dd className="mt-0.5 font-medium">{result.ofw.altName}</dd>
                    </div>
                  )}
                  {result.ofw.type && (
                    <div>
                      <dt className="text-muted">OFW type</dt>
                      <dd className="mt-0.5 font-medium">{result.ofw.type}</dd>
                    </div>
                  )}
                  {result.ofw.managedAreaTypes && (
                    <div>
                      <dt className="text-muted">Managed area types</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.ofw.managedAreaTypes}
                      </dd>
                    </div>
                  )}
                  {result.ofw.ruleId && (
                    <div>
                      <dt className="text-muted">Rule ID</dt>
                      <dd className="mt-0.5 font-medium">{result.ofw.ruleId}</dd>
                    </div>
                  )}
                  {result.ofw.designated && (
                    <div>
                      <dt className="text-muted">Designated</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.ofw.designated}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      OFWs within {result.ofw.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.ofw.nearbyCount > 0 ? "text-danger" : "text-ok"
                      }`}
                    >
                      {result.ofw.nearbyCount}
                    </dd>
                  </div>
                  {result.ofw.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest Outstanding Florida Waters
                        {result.ofw.nearbyCount > result.ofw.nearest.length
                          ? ` (showing ${result.ofw.nearest.length} of ${result.ofw.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.ofw.nearest.map((water) => (
                            <li
                              key={`${water.name}-${water.type}-${water.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {water.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {water.distanceMiles.toFixed(3)} mi
                                {water.type ? ` · ${water.type}` : ""}
                                {water.ruleId ? ` · ${water.ruleId}` : ""}
                                {water.designated
                                  ? ` · designated ${water.designated}`
                                  : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Outstanding Florida Waters have extra anti-degradation
                    protection under FDEP water-quality rules. This is a
                    mapped-waterbody screen, not a discharge-permit
                    determination.
                  </p>
                  <SourceRows
                    source={result.ofw.source}
                    retrievedAt={result.ofw.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.ofwError ??
                    "Outstanding Florida Waters data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Environmental Resource Permits"
              badge={
                result.erp?.nearConservationEasement
                  ? "ERP easement nearby"
                  : result.erp
                    ? `${result.erp.nearbyCount} nearby`
                    : "Unavailable"
              }
              tone={
                result.erp?.nearConservationEasement ||
                (result.erp?.nearbyCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "erp")}
            >
              {result.erp ? (
                <>
                  <div>
                    <dt className="text-muted">
                      ERP permits within {result.erp.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.erp.nearbyCount > 0 ? "text-danger" : "text-ok"
                      }`}
                    >
                      {result.erp.nearbyCount}
                    </dd>
                  </div>
                  {result.erp.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest ERP records
                        {result.erp.nearbyCount > result.erp.nearest.length
                          ? ` (showing ${result.erp.nearest.length} of ${result.erp.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.erp.nearest.map((permit) => (
                            <li
                              key={`${permit.applicationNumber}-${permit.projectName}-${permit.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {permit.projectName}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {permit.distanceMiles.toFixed(3)} mi
                                {permit.agencyAction
                                  ? ` · ${permit.agencyAction}`
                                  : ""}
                                {permit.permitType
                                  ? ` · ${permit.permitType}`
                                  : ""}
                                {permit.applicationNumber
                                  ? ` · ${permit.applicationNumber}`
                                  : ""}
                              </p>
                              {permit.description && (
                                <p className="mt-0.5 text-muted">
                                  {permit.description}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      ERP conservation easement within{" "}
                      {result.erp.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.erp.nearConservationEasement
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.erp.nearConservationEasement ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.erp.easementName && (
                    <div>
                      <dt className="text-muted">Easement name</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.erp.easementName}
                      </dd>
                    </div>
                  )}
                  {result.erp.easementType && (
                    <div>
                      <dt className="text-muted">Easement type</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.erp.easementType}
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP Environmental Resource Permits (from PA) and ERP
                    conservation easement points — screening of mapped permit
                    locations, not a complete permit file or jurisdictional
                    determination.
                  </p>
                  <SourceRows
                    source={result.erp.source}
                    retrievedAt={result.erp.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.erpError ??
                    "Environmental Resource Permit data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Storage tanks (STCM)"
              badge={
                result.tanks
                  ? result.tanks.nearbyDischargeCount > 0
                    ? `${result.tanks.nearbyDischargeCount} discharges`
                    : `${result.tanks.nearbyFacilityCount} nearby`
                  : "Unavailable"
              }
              tone={
                (result.tanks?.nearbyDischargeCount ?? 0) > 0 ||
                (result.tanks?.nearbyFacilityCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "tanks")}
            >
              {result.tanks ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Registered tank facilities within{" "}
                      {result.tanks.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.tanks.nearbyFacilityCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.tanks.nearbyFacilityCount}
                    </dd>
                  </div>
                  {result.tanks.nearestFacilities.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest tank facilities
                        {result.tanks.nearbyFacilityCount >
                        result.tanks.nearestFacilities.length
                          ? ` (showing ${result.tanks.nearestFacilities.length} of ${result.tanks.nearbyFacilityCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.tanks.nearestFacilities.map((site) => (
                            <li
                              key={`${site.name}-${site.address}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.status ? ` · ${site.status}` : ""}
                                {site.facilityType
                                  ? ` · ${site.facilityType}`
                                  : ""}
                                {site.cleanupStatus
                                  ? ` · cleanup ${site.cleanupStatus}`
                                  : ""}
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
                    <dt className="text-muted">
                      Petroleum discharges (PCTS) within{" "}
                      {result.tanks.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.tanks.nearbyDischargeCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.tanks.nearbyDischargeCount}
                    </dd>
                  </div>
                  {result.tanks.nearestDischarges.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest petroleum discharges
                        {result.tanks.nearbyDischargeCount >
                        result.tanks.nearestDischarges.length
                          ? ` (showing ${result.tanks.nearestDischarges.length} of ${result.tanks.nearbyDischargeCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.tanks.nearestDischarges.map((site) => (
                            <li
                              key={`${site.name}-${site.address}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.cleanupStatus
                                  ? ` · ${site.cleanupStatus}`
                                  : ""}
                                {site.dischargeCleanupStatus
                                  ? ` · ${site.dischargeCleanupStatus}`
                                  : ""}
                                {site.eligibilityProgram
                                  ? ` · ${site.eligibilityProgram}`
                                  : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP Storage Tank Contamination Monitoring (STCM) registered
                    tank facilities and petroleum contamination (PCTS)
                    discharges — screening of mapped tank sites, not a Phase I
                    ESA or tank-tightness report.
                  </p>
                  <SourceRows
                    source={result.tanks.source}
                    retrievedAt={result.tanks.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.tanksError ??
                    "Storage tank data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Hazardous waste (CHAZ)"
              badge={
                result.hazwaste
                  ? `${result.hazwaste.nearbyCount} nearby`
                  : "Unavailable"
              }
              tone={
                (result.hazwaste?.nearbyCount ?? 0) > 0 ? "attention" : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "hazwaste")}
            >
              {result.hazwaste ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Hazardous waste facilities within{" "}
                      {result.hazwaste.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.hazwaste.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.hazwaste.nearbyCount}
                    </dd>
                  </div>
                  {result.hazwaste.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest CHAZ facilities
                        {result.hazwaste.nearbyCount >
                        result.hazwaste.nearest.length
                          ? ` (showing ${result.hazwaste.nearest.length} of ${result.hazwaste.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.hazwaste.nearest.map((site) => (
                            <li
                              key={`${site.handlerId}-${site.name}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.generatorStatus
                                  ? ` · ${site.generatorStatus}`
                                  : ""}
                                {site.handlerId ? ` · ${site.handlerId}` : ""}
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
                  <p className="text-xs text-muted">
                    FDEP CHAZ hazardous-waste handlers (generators and related
                    facilities) — screening of mapped RCRA/handler locations,
                    not a waste-manifest or inspection file.
                  </p>
                  <SourceRows
                    source={result.hazwaste.source}
                    retrievedAt={result.hazwaste.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.hazwasteError ??
                    "Hazardous waste data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Institutional controls"
              badge={
                result.icr?.inInstitutionalControl
                  ? "On ICR site"
                  : result.icr
                    ? `${result.icr.nearbyCount} nearby`
                    : "Unavailable"
              }
              tone={
                result.icr?.inInstitutionalControl ? "attention" : "neutral"
              }
              defaultOpen={sectionDefaultOpen(result, "icr")}
            >
              {result.icr ? (
                <>
                  <div>
                    <dt className="text-muted">
                      On an institutional control boundary
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.icr.inInstitutionalControl
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.icr.inInstitutionalControl ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.icr.siteName && (
                    <div>
                      <dt className="text-muted">Site</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.icr.siteName}
                      </dd>
                    </div>
                  )}
                  {result.icr.restrictions && (
                    <div>
                      <dt className="text-muted">Restrictions</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.icr.restrictions}
                      </dd>
                    </div>
                  )}
                  {result.icr.contaminations && (
                    <div>
                      <dt className="text-muted">Contaminants</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.icr.contaminations}
                      </dd>
                    </div>
                  )}
                  {result.icr.media && (
                    <div>
                      <dt className="text-muted">Media</dt>
                      <dd className="mt-0.5 font-medium">{result.icr.media}</dd>
                    </div>
                  )}
                  {result.icr.mechanism && (
                    <div>
                      <dt className="text-muted">Mechanism</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.icr.mechanism}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      ICR sites within {result.icr.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.icr.nearbyCount > 0 ? "text-danger" : "text-ok"
                      }`}
                    >
                      {result.icr.nearbyCount}
                    </dd>
                  </div>
                  {result.icr.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest institutional controls
                        {result.icr.nearbyCount > result.icr.nearest.length
                          ? ` (showing ${result.icr.nearest.length} of ${result.icr.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.icr.nearest.map((site) => (
                            <li
                              key={`${site.controlId}-${site.name}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.mechanism ? ` · ${site.mechanism}` : ""}
                                {site.restrictions
                                  ? ` · ${site.restrictions}`
                                  : ""}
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
                  <p className="text-xs text-muted">
                    FDEP Institutional Controls Registry — recorded use
                    restrictions, engineering controls, and NFA-order
                    boundaries. Screening only, not a title search or
                    recorded-instrument copy.
                  </p>
                  <SourceRows
                    source={result.icr.source}
                    retrievedAt={result.icr.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.icrError ??
                    "Institutional controls data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Impaired waters"
              badge={
                result.impaired?.inImpairedWater
                  ? "In impaired WBID"
                  : result.impaired
                    ? `${result.impaired.nearbyCount} nearby`
                    : "Unavailable"
              }
              tone={
                result.impaired?.inImpairedWater ? "attention" : "neutral"
              }
              defaultOpen={sectionDefaultOpen(result, "impaired")}
            >
              {result.impaired ? (
                <>
                  <div>
                    <dt className="text-muted">In an impaired waterbody</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.impaired.inImpairedWater
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.impaired.inImpairedWater ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.impaired.waterbodyName && (
                    <div>
                      <dt className="text-muted">Waterbody</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.impaired.waterbodyName}
                      </dd>
                    </div>
                  )}
                  {result.impaired.wbid && (
                    <div>
                      <dt className="text-muted">WBID</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.impaired.wbid}
                      </dd>
                    </div>
                  )}
                  {result.impaired.waterbodyType && (
                    <div>
                      <dt className="text-muted">Type</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.impaired.waterbodyType}
                        {result.impaired.waterbodyClass
                          ? ` · class ${result.impaired.waterbodyClass}`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {result.impaired.assessmentStatus && (
                    <div>
                      <dt className="text-muted">Assessment status</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.impaired.assessmentStatus}
                        {result.impaired.assessmentCycle
                          ? ` · cycle ${result.impaired.assessmentCycle}`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {result.impaired.planningGroup && (
                    <div>
                      <dt className="text-muted">Planning group</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.impaired.planningGroup}
                      </dd>
                    </div>
                  )}
                  {result.impaired.parameters.length > 0 && (
                    <div>
                      <dt className="text-muted">Listed parameters</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.impaired.parameters.join(", ")}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Impaired WBIDs within {result.impaired.searchRadiusMiles}{" "}
                      mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.impaired.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.impaired.nearbyCount}
                    </dd>
                  </div>
                  {result.impaired.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest impaired waters
                        {result.impaired.nearbyCount >
                        result.impaired.nearest.length
                          ? ` (showing ${result.impaired.nearest.length} of ${result.impaired.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.impaired.nearest.map((water) => (
                            <li
                              key={`${water.wbid}-${water.name}-${water.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {water.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {water.distanceMiles.toFixed(3)} mi
                                {water.wbid ? ` · ${water.wbid}` : ""}
                                {water.assessmentStatus
                                  ? ` · ${water.assessmentStatus}`
                                  : ""}
                                {water.waterbodyType
                                  ? ` · ${water.waterbodyType}`
                                  : ""}
                              </p>
                              {water.parameters.length > 0 && (
                                <p className="mt-0.5 text-muted">
                                  {water.parameters.join(", ")}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP Impaired Waters (IWR / TMDL verified list). A point
                    inside a WBID polygon means the mapped waterbody is listed
                    as impaired — not that the parcel itself is polluted.
                  </p>
                  <SourceRows
                    source={result.impaired.source}
                    retrievedAt={result.impaired.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.impairedError ??
                    "Impaired waters data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Injection wells"
              badge={
                result.uic?.nearbyClassIFacilityCount
                  ? "Class I nearby"
                  : result.uic
                    ? `${result.uic.nearbyClassVFacilityCount} Class V nearby`
                    : "Unavailable"
              }
              tone={
                (result.uic?.nearbyClassIFacilityCount ?? 0) > 0 ||
                (result.uic?.nearbyClassVFacilityCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "uic")}
            >
              {result.uic ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Class V facilities within{" "}
                      {result.uic.classVSearchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.uic.nearbyClassVFacilityCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.uic.nearbyClassVFacilityCount}
                      {result.uic.nearbyClassVWellCount > 0
                        ? ` (${result.uic.nearbyClassVWellCount} wells)`
                        : ""}
                    </dd>
                  </div>
                  {result.uic.nearestClassV.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest Class V facilities
                        {result.uic.nearbyClassVFacilityCount >
                        result.uic.nearestClassV.length
                          ? ` (showing ${result.uic.nearestClassV.length} of ${result.uic.nearbyClassVFacilityCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.uic.nearestClassV.map((facility) => (
                            <li
                              key={`${facility.facilityId}-${facility.name}-${facility.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {facility.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {facility.distanceMiles.toFixed(3)} mi
                                {facility.wellType
                                  ? ` · ${facility.wellType}`
                                  : ""}
                                {facility.wellCount > 1
                                  ? ` · ${facility.wellCount} wells`
                                  : ""}
                                {facility.facilityStatus
                                  ? ` · ${facility.facilityStatus}`
                                  : ""}
                              </p>
                              {(facility.address || facility.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[facility.address, facility.city]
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
                    <dt className="text-muted">
                      Class I facilities within{" "}
                      {result.uic.classISearchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.uic.nearbyClassIFacilityCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.uic.nearbyClassIFacilityCount}
                      {result.uic.nearbyClassIWellCount > 0
                        ? ` (${result.uic.nearbyClassIWellCount} wells)`
                        : ""}
                    </dd>
                  </div>
                  {result.uic.nearestClassI.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest Class I facilities
                        {result.uic.nearbyClassIFacilityCount >
                        result.uic.nearestClassI.length
                          ? ` (showing ${result.uic.nearestClassI.length} of ${result.uic.nearbyClassIFacilityCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.uic.nearestClassI.map((facility) => (
                            <li
                              key={`${facility.facilityId}-${facility.name}-${facility.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {facility.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {facility.distanceMiles.toFixed(3)} mi
                                {facility.wellType
                                  ? ` · ${facility.wellType}`
                                  : ""}
                                {facility.wellCount > 1
                                  ? ` · ${facility.wellCount} wells`
                                  : ""}
                                {facility.facilityStatus
                                  ? ` · ${facility.facilityStatus}`
                                  : ""}
                              </p>
                              {(facility.address || facility.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[facility.address, facility.city]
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
                  <p className="text-xs text-muted">
                    FDEP Underground Injection Control — Class V wells are
                    typically stormwater drainage or aquifer storage; Class I
                    wells inject industrial or municipal wastewater into deep
                    formations. Screening only, not a well-construction file.
                  </p>
                  <SourceRows
                    source={result.uic.source}
                    retrievedAt={result.uic.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.uicError ??
                    "Underground injection well data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Wastewater"
              badge={
                result.wafr?.nearbyWastewaterCount
                  ? `${result.wafr.nearbyWastewaterCount} facilities nearby`
                  : result.wafr
                    ? `${result.wafr.nearbyStormwaterCount} NPDES stormwater nearby`
                    : "Unavailable"
              }
              tone={
                (result.wafr?.nearbyWastewaterCount ?? 0) > 0 ||
                (result.wafr?.nearbyStormwaterCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "wafr")}
            >
              {result.wafr ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Wastewater facilities within{" "}
                      {result.wafr.wastewaterSearchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.wafr.nearbyWastewaterCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.wafr.nearbyWastewaterCount}
                    </dd>
                  </div>
                  {result.wafr.nearestWastewater.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest wastewater facilities
                        {result.wafr.nearbyWastewaterCount >
                        result.wafr.nearestWastewater.length
                          ? ` (showing ${result.wafr.nearestWastewater.length} of ${result.wafr.nearbyWastewaterCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.wafr.nearestWastewater.map((facility) => (
                            <li
                              key={`${facility.facilityId}-${facility.name}-${facility.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {facility.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {facility.distanceMiles.toFixed(3)} mi
                                {facility.facilityType
                                  ? ` · ${facility.facilityType}`
                                  : ""}
                                {facility.status ? ` · ${facility.status}` : ""}
                                {facility.npdesSurfaceDischarge
                                  ? " · NPDES surface discharge"
                                  : ""}
                              </p>
                              {facility.program && (
                                <p className="mt-0.5 text-muted">
                                  {facility.program}
                                  {facility.facilityId
                                    ? ` · ${facility.facilityId}`
                                    : ""}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      NPDES stormwater facilities within{" "}
                      {result.wafr.stormwaterSearchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.wafr.nearbyStormwaterCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.wafr.nearbyStormwaterCount}
                    </dd>
                  </div>
                  {result.wafr.nearestStormwater.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest NPDES stormwater
                        {result.wafr.nearbyStormwaterCount >
                        result.wafr.nearestStormwater.length
                          ? ` (showing ${result.wafr.nearestStormwater.length} of ${result.wafr.nearbyStormwaterCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.wafr.nearestStormwater.map((facility) => (
                            <li
                              key={`${facility.facilityId}-${facility.name}-${facility.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {facility.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {facility.distanceMiles.toFixed(3)} mi
                                {facility.permitType
                                  ? ` · ${facility.permitType}`
                                  : facility.facilityType
                                    ? ` · ${facility.facilityType}`
                                    : ""}
                                {facility.status ? ` · ${facility.status}` : ""}
                              </p>
                              {facility.facilityId && (
                                <p className="mt-0.5 text-muted">
                                  {facility.facilityId}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP Wastewater Facility Regulation (WAFR) — domestic and
                    industrial wastewater facilities plus NPDES stormwater
                    construction and industrial permits. Screening only, not a
                    permit file review.
                  </p>
                  <SourceRows
                    source={result.wafr.source}
                    retrievedAt={result.wafr.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.wafrError ??
                    "Wastewater / NPDES stormwater data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Public water supply"
              badge={
                result.pws?.nearestLsli.some((item) => (item.leadCount ?? 0) > 0)
                  ? "Lead service lines nearby"
                  : result.pws?.nearestLsli.some(
                        (item) => (item.unknownCount ?? 0) > 0,
                      )
                    ? "Unknown lead inventory"
                    : result.pws
                      ? `${result.pws.nearbyPlantCount} plants nearby`
                      : "Unavailable"
              }
              tone={
                (result.pws?.nearbyPlantCount ?? 0) > 0 ||
                (result.pws?.nearbyLsliCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "pws")}
            >
              {result.pws ? (
                <>
                  <div>
                    <dt className="text-muted">
                      PWS plants within {result.pws.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.pws.nearbyPlantCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.pws.nearbyPlantCount}
                    </dd>
                  </div>
                  {result.pws.nearestPlants.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest plants
                        {result.pws.nearbyPlantCount >
                        result.pws.nearestPlants.length
                          ? ` (showing ${result.pws.nearestPlants.length} of ${result.pws.nearbyPlantCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.pws.nearestPlants.map((plant) => (
                            <li
                              key={`${plant.pwsId}-${plant.plantName}-${plant.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {plant.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {plant.distanceMiles.toFixed(3)} mi
                                {plant.plantName
                                  ? ` · ${plant.plantName}`
                                  : ""}
                                {plant.pwsType ? ` · ${plant.pwsType}` : ""}
                                {plant.status ? ` · ${plant.status}` : ""}
                              </p>
                              {(plant.city || plant.populationServed != null) && (
                                <p className="mt-0.5 text-muted">
                                  {[
                                    plant.city,
                                    plant.populationServed != null
                                      ? `${plant.populationServed.toLocaleString("en-US")} served`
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
                    <dt className="text-muted">
                      PWS wells within {result.pws.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.pws.nearbyWellCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.pws.nearbyWellCount}
                      {result.pws.nearbyWellSystemCount > 0
                        ? ` (${result.pws.nearbyWellSystemCount} system${result.pws.nearbyWellSystemCount === 1 ? "" : "s"})`
                        : ""}
                    </dd>
                  </div>
                  {result.pws.nearestWellSystems.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest well systems
                        {result.pws.nearbyWellSystemCount >
                        result.pws.nearestWellSystems.length
                          ? ` (showing ${result.pws.nearestWellSystems.length} of ${result.pws.nearbyWellSystemCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.pws.nearestWellSystems.map((system) => (
                            <li
                              key={`${system.pwsId}-${system.name}-${system.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {system.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {system.distanceMiles.toFixed(3)} mi
                                {system.wellCount > 0
                                  ? ` · ${system.wellCount} well${system.wellCount === 1 ? "" : "s"}`
                                  : ""}
                                {system.nearestWellName
                                  ? ` · ${system.nearestWellName}`
                                  : ""}
                                {system.aquifer ? ` · ${system.aquifer}` : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Lead service line inventories within{" "}
                      {result.pws.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.pws.nearbyLsliCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.pws.nearbyLsliCount}
                    </dd>
                  </div>
                  {result.pws.nearestLsli.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest LSLI systems
                        {result.pws.nearbyLsliCount >
                        result.pws.nearestLsli.length
                          ? ` (showing ${result.pws.nearestLsli.length} of ${result.pws.nearbyLsliCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.pws.nearestLsli.map((system) => (
                            <li
                              key={`${system.pwsId}-${system.name}-${system.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {system.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {system.distanceMiles.toFixed(3)} mi
                                {system.leadCount != null
                                  ? ` · ${system.leadCount.toLocaleString("en-US")} lead`
                                  : ""}
                                {system.galvanizedRequiringReplacement
                                  ? ` · ${system.galvanizedRequiringReplacement.toLocaleString("en-US")} GRR`
                                  : ""}
                                {system.unknownCount != null
                                  ? ` · ${system.unknownCount.toLocaleString("en-US")} unknown`
                                  : ""}
                                {system.nonLeadCount != null
                                  ? ` · ${system.nonLeadCount.toLocaleString("en-US")} non-lead`
                                  : ""}
                              </p>
                              {system.serviceConnections != null && (
                                <p className="mt-0.5 text-muted">
                                  {system.serviceConnections.toLocaleString(
                                    "en-US",
                                  )}{" "}
                                  service connections
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP Public Water Supply — plants and wells exclude
                    federally owned systems. LSLI points are placed at a plant
                    location for each system, not at this parcel. Screening
                    only, not a tap-sample or service-line file.
                  </p>
                  <SourceRows
                    source={result.pws.source}
                    retrievedAt={result.pws.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.pwsError ??
                    "Public water supply data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Aquatic Preserves"
              badge={
                result.aquatic?.inAquaticPreserve
                  ? "In preserve"
                  : result.aquatic
                    ? `${result.aquatic.nearbyPreserveCount} nearby`
                    : "Unavailable"
              }
              tone={
                result.aquatic?.inAquaticPreserve ||
                (result.aquatic?.nearbyPreserveCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "aquatic")}
            >
              {result.aquatic ? (
                <>
                  <div>
                    <dt className="text-muted">In aquatic preserve</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.aquatic.inAquaticPreserve
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.aquatic.inAquaticPreserve ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.aquatic.name && (
                    <div>
                      <dt className="text-muted">Preserve</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.aquatic.name}
                      </dd>
                    </div>
                  )}
                  {result.aquatic.region && (
                    <div>
                      <dt className="text-muted">Region</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.aquatic.region}
                      </dd>
                    </div>
                  )}
                  {result.aquatic.counties && (
                    <div>
                      <dt className="text-muted">Counties</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.aquatic.counties}
                      </dd>
                    </div>
                  )}
                  {result.aquatic.acres != null && (
                    <div>
                      <dt className="text-muted">Acres</dt>
                      <dd className="mt-0.5 font-medium">
                        {formatAcres(result.aquatic.acres)}
                      </dd>
                    </div>
                  )}
                  {result.aquatic.url && (
                    <div>
                      <dt className="text-muted">FDEP webpage</dt>
                      <dd className="mt-0.5 font-medium">
                        <a
                          href={result.aquatic.url}
                          className="text-accent underline-offset-2 hover:underline"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {result.aquatic.url}
                        </a>
                      </dd>
                    </div>
                  )}
                  {result.aquatic.summary && (
                    <div>
                      <dt className="text-muted">Summary</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.aquatic.summary}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Aquatic preserves within{" "}
                      {result.aquatic.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.aquatic.nearbyPreserveCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.aquatic.nearbyPreserveCount}
                    </dd>
                  </div>
                  {result.aquatic.nearestPreserves.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest aquatic preserves
                        {result.aquatic.nearbyPreserveCount >
                        result.aquatic.nearestPreserves.length
                          ? ` (showing ${result.aquatic.nearestPreserves.length} of ${result.aquatic.nearbyPreserveCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.aquatic.nearestPreserves.map((preserve) => (
                            <li
                              key={`${preserve.name}-${preserve.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {preserve.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {preserve.distanceMiles.toFixed(3)} mi
                                {preserve.region
                                  ? ` · ${preserve.region}`
                                  : ""}
                                {preserve.acres != null
                                  ? ` · ${formatAcres(preserve.acres)} acres`
                                  : ""}
                              </p>
                              {preserve.counties && (
                                <p className="mt-0.5 text-muted">
                                  {preserve.counties}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Public beach access within{" "}
                      {result.aquatic.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.aquatic.nearbyBeachAccessCount > 0
                          ? "text-accent"
                          : "text-ok"
                      }`}
                    >
                      {result.aquatic.nearbyBeachAccessCount}
                    </dd>
                  </div>
                  {result.aquatic.nearestBeachAccess.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest public beach access
                        {result.aquatic.nearbyBeachAccessCount >
                        result.aquatic.nearestBeachAccess.length
                          ? ` (showing ${result.aquatic.nearestBeachAccess.length} of ${result.aquatic.nearbyBeachAccessCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.aquatic.nearestBeachAccess.map((site) => (
                            <li
                              key={`${site.name}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.city ? ` · ${site.city}` : ""}
                                {site.accessStatus
                                  ? ` · ${site.accessStatus}`
                                  : ""}
                              </p>
                              {site.address && (
                                <p className="mt-0.5 text-muted">
                                  {site.address}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Florida Aquatic Preserves are sovereign submerged lands
                    managed for water quality and habitat. This is a
                    mapped-boundary screen, not a dock, dredge, or
                    submerged-lands lease determination. Beach access points
                    come from the same FDEP service.
                  </p>
                  <SourceRows
                    source={result.aquatic.source}
                    retrievedAt={result.aquatic.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.aquaticError ??
                    "Aquatic preserve data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Septic Systems"
              badge={
                result.septic
                  ? `${result.septic.nearbyCount} nearby`
                  : "Unavailable"
              }
              tone={(result.septic?.nearbyCount ?? 0) > 0 ? "attention" : "ok"}
              defaultOpen={sectionDefaultOpen(result, "septic")}
            >
              {result.septic ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Septic inventory points within{" "}
                      {result.septic.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.septic.nearbyCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.septic.nearbyCount}
                    </dd>
                  </div>
                  {result.septic.nearest.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest septic inventory points
                        {result.septic.nearbyCount > result.septic.nearest.length
                          ? ` (showing ${result.septic.nearest.length} of ${result.septic.nearbyCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.septic.nearest.map((site) => (
                            <li
                              key={`${site.parcelId ?? site.address ?? "site"}-${site.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {site.address ??
                                  site.parcelId ??
                                  "Unnamed parcel"}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {site.distanceMiles.toFixed(3)} mi
                                {site.wastewaterClassLabel
                                  ? ` · ${site.wastewaterClassLabel}`
                                  : ""}
                                {site.inventoryYear
                                  ? ` · ${site.inventoryYear}`
                                  : ""}
                              </p>
                              {(site.city || site.zip) && (
                                <p className="mt-0.5 text-muted">
                                  {[site.city, site.zip]
                                    .filter(Boolean)
                                    .join(" ")}
                                </p>
                              )}
                              {site.sourceName && (
                                <p className="mt-0.5 text-muted">
                                  {site.sourceName}
                                  {site.sourceType
                                    ? ` · ${site.sourceType}`
                                    : ""}
                                </p>
                              )}
                              {site.parcelId && site.address && (
                                <p className="mt-0.5 text-muted">
                                  Parcel {site.parcelId}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    FDEP septic inventory points are modeled parcel estimates
                    (often 2009–2016), not a permit, inspection, or current
                    sewer-connection file. Screening only.
                  </p>
                  <SourceRows
                    source={result.septic.source}
                    retrievedAt={result.septic.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.septicError ??
                    "Septic system data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="BMAP & Restoration Plans"
              badge={
                result.bmap?.inBmap
                  ? "In BMAP"
                  : result.bmap?.inAlternativeRestorationPlan
                    ? "In restoration plan"
                    : result.bmap?.inSpringsPriorityFocusArea
                      ? "In springs PFA"
                      : result.bmap
                        ? `${
                            result.bmap.nearbyBmapCount +
                            result.bmap.nearbySpringsPfaCount +
                            result.bmap.nearbyAlternativePlanCount
                          } nearby`
                        : "Unavailable"
              }
              tone={
                result.bmap?.inBmap ||
                result.bmap?.inSpringsPriorityFocusArea ||
                result.bmap?.inAlternativeRestorationPlan ||
                (result.bmap?.nearbyBmapCount ?? 0) > 0 ||
                (result.bmap?.nearbySpringsPfaCount ?? 0) > 0 ||
                (result.bmap?.nearbyAlternativePlanCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "bmap")}
            >
              {result.bmap ? (
                <>
                  <div>
                    <dt className="text-muted">In Basin Management Action Plan</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.bmap.inBmap ? "text-danger" : "text-ok"
                      }`}
                    >
                      {result.bmap.inBmap ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.bmap.bmapName && (
                    <div>
                      <dt className="text-muted">BMAP</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.bmap.bmapName}
                      </dd>
                    </div>
                  )}
                  {result.bmap.bmapStatus && (
                    <div>
                      <dt className="text-muted">BMAP status</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.bmap.bmapStatus}
                      </dd>
                    </div>
                  )}
                  {result.bmap.bmapParameters && (
                    <div>
                      <dt className="text-muted">BMAP parameters</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.bmap.bmapParameters}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      BMAP areas within {result.bmap.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.bmap.nearbyBmapCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.bmap.nearbyBmapCount}
                    </dd>
                  </div>
                  {result.bmap.nearestBmaps.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest BMAP areas
                        {result.bmap.nearbyBmapCount >
                        result.bmap.nearestBmaps.length
                          ? ` (showing ${result.bmap.nearestBmaps.length} of ${result.bmap.nearbyBmapCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.bmap.nearestBmaps.map((area) => (
                            <li
                              key={`${area.name}-${area.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {area.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {area.distanceMiles.toFixed(3)} mi
                                {area.status ? ` · ${area.status}` : ""}
                                {area.type ? ` · ${area.type}` : ""}
                              </p>
                              {area.parameters && (
                                <p className="mt-0.5 text-muted">
                                  {area.parameters}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      In springs priority focus area
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.bmap.inSpringsPriorityFocusArea
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.bmap.inSpringsPriorityFocusArea ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.bmap.springsPfaName && (
                    <div>
                      <dt className="text-muted">Springs PFA</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.bmap.springsPfaName}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Springs PFAs within {result.bmap.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.bmap.nearbySpringsPfaCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.bmap.nearbySpringsPfaCount}
                    </dd>
                  </div>
                  {result.bmap.nearestSpringsPfas.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest springs priority focus areas
                        {result.bmap.nearbySpringsPfaCount >
                        result.bmap.nearestSpringsPfas.length
                          ? ` (showing ${result.bmap.nearestSpringsPfas.length} of ${result.bmap.nearbySpringsPfaCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.bmap.nearestSpringsPfas.map((area) => (
                            <li
                              key={`${area.name}-${area.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {area.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {area.distanceMiles.toFixed(3)} mi
                                {area.protection
                                  ? ` · ${area.protection}`
                                  : ""}
                                {area.status ? ` · ${area.status}` : ""}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      In alternative restoration plan
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.bmap.inAlternativeRestorationPlan
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.bmap.inAlternativeRestorationPlan ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.bmap.alternativePlanName && (
                    <div>
                      <dt className="text-muted">Restoration plan</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.bmap.alternativePlanName}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Alternative restoration plans within{" "}
                      {result.bmap.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.bmap.nearbyAlternativePlanCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.bmap.nearbyAlternativePlanCount}
                    </dd>
                  </div>
                  {result.bmap.nearestAlternativePlans.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest alternative restoration plans
                        {result.bmap.nearbyAlternativePlanCount >
                        result.bmap.nearestAlternativePlans.length
                          ? ` (showing ${result.bmap.nearestAlternativePlans.length} of ${result.bmap.nearbyAlternativePlanCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.bmap.nearestAlternativePlans.map((plan) => (
                            <li
                              key={`${plan.name}-${plan.wbid ?? ""}-${plan.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {plan.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {plan.distanceMiles.toFixed(3)} mi
                                {plan.waterbody ? ` · ${plan.waterbody}` : ""}
                                {plan.wbid ? ` · WBID ${plan.wbid}` : ""}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {[
                                  plan.planType,
                                  plan.parameter,
                                  plan.adoptedYear
                                    ? `adopted ${plan.adoptedYear}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    BMAPs and alternative restoration plans set nutrient /
                    pollutant reduction obligations for impaired waters.
                    Springs priority focus areas flag heightened springs
                    protection. This is a mapped-plan screen, not a project
                    compliance determination.
                  </p>
                  <SourceRows
                    source={result.bmap.source}
                    retrievedAt={result.bmap.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.bmapError ??
                    "BMAP / restoration plan data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Mitigation Banks"
              badge={
                result.mitigation?.inServiceArea
                  ? `${result.mitigation.serviceAreaCount} service areas`
                  : result.mitigation
                    ? `${result.mitigation.nearbyBankCount} nearby`
                    : "Unavailable"
              }
              tone={
                result.mitigation?.inServiceArea ||
                (result.mitigation?.nearbyBankCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "mitigation")}
            >
              {result.mitigation ? (
                <>
                  <div>
                    <dt className="text-muted">
                      In mitigation bank service area
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.mitigation.inServiceArea
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.mitigation.inServiceArea ? "Yes" : "No"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Service areas covering point</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.mitigation.serviceAreaCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.mitigation.serviceAreaCount}
                    </dd>
                  </div>
                  {result.mitigation.serviceAreas.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Mitigation bank service areas
                        {result.mitigation.serviceAreaCount >
                        result.mitigation.serviceAreas.length
                          ? ` (showing ${result.mitigation.serviceAreas.length} of ${result.mitigation.serviceAreaCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.mitigation.serviceAreas.map((area) => (
                            <li
                              key={`${area.siteId ?? area.name}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {area.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {[
                                  area.permittingAgency,
                                  area.siteId ? `site ${area.siteId}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                              {(area.contact || area.phone) && (
                                <p className="mt-0.5 text-muted">
                                  {[area.contact, area.phone]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              )}
                              {area.website && (
                                <p className="mt-0.5 font-medium">
                                  <a
                                    href={area.website}
                                    className="text-accent underline-offset-2 hover:underline"
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Bank website
                                  </a>
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Mitigation banks within{" "}
                      {result.mitigation.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.mitigation.nearbyBankCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.mitigation.nearbyBankCount}
                    </dd>
                  </div>
                  {result.mitigation.nearestBanks.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest mitigation banks
                        {result.mitigation.nearbyBankCount >
                        result.mitigation.nearestBanks.length
                          ? ` (showing ${result.mitigation.nearestBanks.length} of ${result.mitigation.nearbyBankCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.mitigation.nearestBanks.map((bank) => (
                            <li
                              key={`${bank.siteId ?? bank.name}-${bank.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {bank.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {bank.distanceMiles.toFixed(3)} mi
                                {bank.county ? ` · ${bank.county}` : ""}
                                {bank.status ? ` · ${bank.status}` : ""}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {[
                                  bank.permittingAgency,
                                  bank.acres != null
                                    ? `${formatAcres(bank.acres)} acres`
                                    : null,
                                  bank.potentialCredits != null
                                    ? `${bank.potentialCredits.toLocaleString("en-US")} potential credits`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                              {bank.website && (
                                <p className="mt-0.5 font-medium">
                                  <a
                                    href={bank.website}
                                    className="text-accent underline-offset-2 hover:underline"
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Bank website
                                  </a>
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Mitigation bank service areas show which banks can sell
                    credits for wetland impacts at this location. Nearby bank
                    polygons are the actual bank sites. Screening only, not a
                    credit availability or permit determination.
                  </p>
                  <SourceRows
                    source={result.mitigation.source}
                    retrievedAt={result.mitigation.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.mitigationError ??
                    "Mitigation bank data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Numeric Nutrient Criteria"
              badge={
                result.nnc?.nearbyEstuaryCount
                  ? `${result.nnc.nearbyEstuaryCount} estuary nearby`
                  : result.nnc?.nearbyCoastalCount
                    ? `${result.nnc.nearbyCoastalCount} coastal nearby`
                    : result.nnc?.inStreamNutrientRegion
                      ? result.nnc.streamRegion
                        ? `Stream · ${result.nnc.streamRegion}`
                        : "Stream region"
                      : result.nnc
                        ? "None nearby"
                        : "Unavailable"
              }
              tone={
                (result.nnc?.nearbyEstuaryCount ?? 0) > 0 ||
                (result.nnc?.nearbyCoastalCount ?? 0) > 0
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "nnc")}
            >
              {result.nnc ? (
                <>
                  <div>
                    <dt className="text-muted">In stream nutrient region</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.nnc.inStreamNutrientRegion
                          ? "text-accent"
                          : "text-ok"
                      }`}
                    >
                      {result.nnc.inStreamNutrientRegion ? "Yes" : "No"}
                    </dd>
                  </div>
                  {result.nnc.streamRegion && (
                    <div>
                      <dt className="text-muted">Stream watershed region</dt>
                      <dd className="mt-0.5 font-semibold">
                        {result.nnc.streamRegion}
                      </dd>
                    </div>
                  )}
                  {result.nnc.streamRuleCitation && (
                    <div>
                      <dt className="text-muted">Stream rule</dt>
                      <dd className="mt-0.5 font-medium">
                        {result.nnc.streamRuleUrl ? (
                          <a
                            href={result.nnc.streamRuleUrl}
                            className="text-accent underline-offset-2 hover:underline"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {result.nnc.streamRuleCitation}
                          </a>
                        ) : (
                          result.nnc.streamRuleCitation
                        )}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Estuary NNC segments within{" "}
                      {result.nnc.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.nnc.nearbyEstuaryCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.nnc.nearbyEstuaryCount}
                    </dd>
                  </div>
                  {result.nnc.nearestEstuaries.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest estuary nutrient segments
                        {result.nnc.nearbyEstuaryCount >
                        result.nnc.nearestEstuaries.length
                          ? ` (showing ${result.nnc.nearestEstuaries.length} of ${result.nnc.nearbyEstuaryCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.nnc.nearestEstuaries.map((segment) => (
                            <li
                              key={`${segment.estuary}-${segment.segmentCode ?? segment.segmentName ?? ""}-${segment.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {segment.estuary}
                                {segment.segmentName
                                  ? ` · ${segment.segmentName}`
                                  : ""}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {segment.distanceMiles.toFixed(3)} mi
                                {segment.segmentCode
                                  ? ` · ${segment.segmentCode}`
                                  : ""}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {[
                                  segment.chlaText
                                    ? `Chl-a ${segment.chlaText}`
                                    : null,
                                  segment.tnText
                                    ? `TN ${segment.tnText}`
                                    : null,
                                  segment.tpText
                                    ? `TP ${segment.tpText}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                              {segment.ruleCitation && (
                                <p className="mt-0.5 text-muted">
                                  {segment.ruleUrl ? (
                                    <a
                                      href={segment.ruleUrl}
                                      className="text-accent underline-offset-2 hover:underline"
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      {segment.ruleCitation}
                                    </a>
                                  ) : (
                                    segment.ruleCitation
                                  )}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      Coastal NNC segments within{" "}
                      {result.nnc.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.nnc.nearbyCoastalCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.nnc.nearbyCoastalCount}
                    </dd>
                  </div>
                  {result.nnc.nearestCoastal.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest coastal nutrient segments
                        {result.nnc.nearbyCoastalCount >
                        result.nnc.nearestCoastal.length
                          ? ` (showing ${result.nnc.nearestCoastal.length} of ${result.nnc.nearbyCoastalCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.nnc.nearestCoastal.map((segment) => (
                            <li
                              key={`${segment.region}-${segment.segmentCode ?? ""}-${segment.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {segment.region}
                                {segment.segmentCode
                                  ? ` · ${segment.segmentCode}`
                                  : ""}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {segment.distanceMiles.toFixed(3)} mi
                                {segment.chlaText
                                  ? ` · Chl-a ${segment.chlaText}`
                                  : ""}
                              </p>
                              {segment.ruleCitation && (
                                <p className="mt-0.5 text-muted">
                                  {segment.ruleUrl ? (
                                    <a
                                      href={segment.ruleUrl}
                                      className="text-accent underline-offset-2 hover:underline"
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      {segment.ruleCitation}
                                    </a>
                                  ) : (
                                    segment.ruleCitation
                                  )}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Florida Numeric Nutrient Criteria set chlorophyll-a,
                    nitrogen, and phosphorus thresholds for streams, estuaries,
                    and coastal waters under Chapter 62-302, F.A.C. This is a
                    mapped-criteria screen, not a water-quality sample or
                    impairment determination.
                  </p>
                  <SourceRows
                    source={result.nnc.source}
                    retrievedAt={result.nnc.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.nncError ??
                    "Numeric nutrient criteria data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Aquifer DRASTIC"
              badge={
                result.aquifer?.highestVulnerability
                  ? result.aquifer.highestIndex != null
                    ? `${result.aquifer.highestVulnerability} · ${result.aquifer.highestIndex}`
                    : result.aquifer.highestVulnerability
                  : result.aquifer
                    ? "Rated"
                    : "Unavailable"
              }
              tone={
                (result.aquifer?.highestIndex ?? 0) >= 140
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "aquifer")}
            >
              {result.aquifer ? (
                <>
                  {result.aquifer.highestVulnerability && (
                    <div>
                      <dt className="text-muted">Highest vulnerability</dt>
                      <dd
                        className={`mt-0.5 font-semibold ${
                          (result.aquifer.highestIndex ?? 0) >= 140
                            ? "text-danger"
                            : "text-ok"
                        }`}
                      >
                        {result.aquifer.highestVulnerability}
                        {result.aquifer.highestIndex != null
                          ? ` · index ${result.aquifer.highestIndex}`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {[
                    {
                      label: "Surficial aquifer (general)",
                      rating: result.aquifer.surficial,
                    },
                    {
                      label: "Surficial aquifer (pesticide)",
                      rating: result.aquifer.pesticideSurficial,
                    },
                    {
                      label: "Intermediate aquifer (general)",
                      rating: result.aquifer.intermediate,
                    },
                    {
                      label: "Intermediate aquifer (pesticide)",
                      rating: result.aquifer.pesticideIntermediate,
                    },
                    {
                      label: "Floridan aquifer (general)",
                      rating: result.aquifer.floridan,
                    },
                    {
                      label: "Floridan aquifer (pesticide)",
                      rating: result.aquifer.pesticideFloridan,
                    },
                  ]
                    .filter((row) => row.rating)
                    .map(({ label, rating }) => (
                      <div key={label}>
                        <dt className="mb-1.5 text-muted">{label}</dt>
                        <dd>
                          <div className="rounded-md border border-border/70 px-3 py-2">
                            <p className="font-medium text-foreground">
                              {rating!.vulnerability ?? "Rated"}
                              {rating!.index != null
                                ? ` · index ${rating!.index}`
                                : ""}
                            </p>
                            <p className="mt-0.5 text-muted">
                              {[
                                rating!.setting
                                  ? `setting ${rating!.setting}`
                                  : null,
                                rating!.depthToWater != null
                                  ? `DW ${rating!.depthToWater}`
                                  : null,
                                rating!.netRecharge != null
                                  ? `NR ${rating!.netRecharge}`
                                  : null,
                                rating!.aquiferMedia != null
                                  ? `AM ${rating!.aquiferMedia}`
                                  : null,
                                rating!.soilMedia != null
                                  ? `SM ${rating!.soilMedia}`
                                  : null,
                                rating!.topography != null
                                  ? `T ${rating!.topography}`
                                  : null,
                                rating!.impactVadose != null
                                  ? `IV ${rating!.impactVadose}`
                                  : null,
                                rating!.hydraulicConductivity != null
                                  ? `HC ${rating!.hydraulicConductivity}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </dd>
                      </div>
                    ))}
                  <p className="text-xs text-muted">
                    DRASTIC rates relative groundwater contamination
                    vulnerability (Depth to water, net Recharge, Aquifer media,
                    Soil media, Topography, Impact of vadose zone, hydraulic
                    Conductivity). Higher index means more vulnerable. Screening
                    only, not a site hydrogeology study.
                  </p>
                  <SourceRows
                    source={result.aquifer.source}
                    retrievedAt={result.aquifer.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.aquiferError ??
                    "Aquifer DRASTIC data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Air Quality / ARMS"
              badge={
                result.arms?.nearbyActiveCount
                  ? `${result.arms.nearbyActiveCount} active nearby`
                  : result.arms?.highestAqiCategory
                    ? result.arms.highestAqiValue != null
                      ? `AQI ${result.arms.highestAqiCategory} · ${result.arms.highestAqiValue}`
                      : `AQI ${result.arms.highestAqiCategory}`
                    : result.arms
                      ? `${result.arms.nearbyFacilityCount} nearby`
                      : "Unavailable"
              }
              tone={
                (result.arms?.nearbyActiveCount ?? 0) > 0 ||
                Boolean(
                  result.arms?.highestAqiCategory &&
                    result.arms.highestAqiCategory.toUpperCase() !== "GOOD",
                )
                  ? "attention"
                  : "ok"
              }
              defaultOpen={sectionDefaultOpen(result, "arms")}
            >
              {result.arms ? (
                <>
                  <div>
                    <dt className="text-muted">
                      ARMS facilities within{" "}
                      {result.arms.facilitySearchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.arms.nearbyFacilityCount > 0
                          ? "text-danger"
                          : "text-ok"
                      }`}
                    >
                      {result.arms.nearbyFacilityCount}
                      {result.arms.nearbyActiveCount > 0
                        ? ` · ${result.arms.nearbyActiveCount} active`
                        : ""}
                    </dd>
                  </div>
                  {result.arms.nearestFacilities.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest ARMS facilities
                        {result.arms.nearbyFacilityCount >
                        result.arms.nearestFacilities.length
                          ? ` (showing ${result.arms.nearestFacilities.length} of ${result.arms.nearbyFacilityCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.arms.nearestFacilities.map((facility) => (
                            <li
                              key={`${facility.airsId ?? facility.name}-${facility.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {facility.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {facility.distanceMiles.toFixed(3)} mi
                                {facility.status
                                  ? ` · ${facility.status}`
                                  : ""}
                                {facility.facilityType
                                  ? ` · ${facility.facilityType}`
                                  : ""}
                                {facility.titleV ? " · Title V" : ""}
                              </p>
                              {(facility.address || facility.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[facility.address, facility.city, facility.zip]
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                              {(facility.vocTons != null ||
                                facility.noxTons != null ||
                                facility.pm10Tons != null) && (
                                <p className="mt-0.5 text-muted">
                                  {[
                                    facility.vocTons != null
                                      ? `VOC ${facility.vocTons} tpy`
                                      : null,
                                    facility.noxTons != null
                                      ? `NOx ${facility.noxTons} tpy`
                                      : null,
                                    facility.pm10Tons != null
                                      ? `PM10 ${facility.pm10Tons} tpy`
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
                    <dt className="text-muted">
                      Air quality monitors within{" "}
                      {result.arms.airQualitySearchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.arms.nearbyMonitorCount > 0
                          ? "text-accent"
                          : "text-ok"
                      }`}
                    >
                      {result.arms.nearbyMonitorCount}
                    </dd>
                  </div>
                  {result.arms.highestAqiCategory && (
                    <div>
                      <dt className="text-muted">Highest nearby AQI</dt>
                      <dd
                        className={`mt-0.5 font-semibold ${
                          result.arms.highestAqiCategory.toUpperCase() ===
                          "GOOD"
                            ? "text-ok"
                            : "text-danger"
                        }`}
                      >
                        {result.arms.highestAqiCategory}
                        {result.arms.highestAqiValue != null
                          ? ` · ${result.arms.highestAqiValue}`
                          : ""}
                      </dd>
                    </div>
                  )}
                  {result.arms.nearestMonitors.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest air quality monitors
                        {result.arms.nearbyMonitorCount >
                        result.arms.nearestMonitors.length
                          ? ` (showing ${result.arms.nearestMonitors.length} of ${result.arms.nearbyMonitorCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.arms.nearestMonitors.map((monitor) => (
                            <li
                              key={`${monitor.siteId ?? monitor.name}-${monitor.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {monitor.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {monitor.distanceMiles.toFixed(3)} mi
                                {monitor.aqiCategory
                                  ? ` · ${monitor.aqiCategory}`
                                  : ""}
                                {monitor.aqiValue != null
                                  ? ` · AQI ${monitor.aqiValue}`
                                  : ""}
                              </p>
                              {monitor.responsiblePollutant && (
                                <p className="mt-0.5 text-muted">
                                  {monitor.responsiblePollutant}
                                </p>
                              )}
                              {monitor.detailUrl && (
                                <p className="mt-0.5 font-medium">
                                  <a
                                    href={monitor.detailUrl}
                                    className="text-accent underline-offset-2 hover:underline"
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Hourly detail
                                  </a>
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    ARMS lists air-permitted facilities; Title V marks major
                    sources. Nearby AQI comes from FDEP current air-quality
                    monitors and can change daily. Screening only, not a
                    compliance or exposure assessment.
                  </p>
                  <SourceRows
                    source={result.arms.source}
                    retrievedAt={result.arms.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.armsError ??
                    "Air quality / ARMS data is unavailable for this location."}
                </p>
              )}
            </ResultSection>

            <ResultSection
              title="Clean Marinas / CVA Pumpouts"
              badge={
                result.cleanMarina
                  ? (result.cleanMarina.nearbyMarinaCount > 0 ||
                      result.cleanMarina.nearbyPumpoutCount > 0)
                    ? [
                        result.cleanMarina.nearbyMarinaCount > 0
                          ? `${result.cleanMarina.nearbyMarinaCount} marina${result.cleanMarina.nearbyMarinaCount === 1 ? "" : "s"}`
                          : null,
                        result.cleanMarina.nearbyPumpoutCount > 0
                          ? `${result.cleanMarina.nearbyPumpoutCount} pumpout${result.cleanMarina.nearbyPumpoutCount === 1 ? "" : "s"}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "None nearby"
                  : "Unavailable"
              }
              tone="ok"
              defaultOpen={sectionDefaultOpen(result, "cleanMarina")}
            >
              {result.cleanMarina ? (
                <>
                  <div>
                    <dt className="text-muted">
                      Clean Marinas within{" "}
                      {result.cleanMarina.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.cleanMarina.nearbyMarinaCount > 0
                          ? "text-accent"
                          : "text-ok"
                      }`}
                    >
                      {result.cleanMarina.nearbyMarinaCount}
                    </dd>
                  </div>
                  {result.cleanMarina.nearestMarinas.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest Clean Marinas
                        {result.cleanMarina.nearbyMarinaCount >
                        result.cleanMarina.nearestMarinas.length
                          ? ` (showing ${result.cleanMarina.nearestMarinas.length} of ${result.cleanMarina.nearbyMarinaCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.cleanMarina.nearestMarinas.map((marina) => (
                            <li
                              key={`${marina.cmpId ?? marina.name}-${marina.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {marina.name}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {marina.distanceMiles.toFixed(3)} mi
                                {marina.facilityType
                                  ? ` · ${marina.facilityType}`
                                  : ""}
                                {marina.waterbody
                                  ? ` · ${marina.waterbody}`
                                  : ""}
                              </p>
                              {(marina.address || marina.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[marina.address, marina.city, marina.zip]
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                              {(marina.wetSlips != null ||
                                marina.dryStorage != null ||
                                marina.pumpout) && (
                                <p className="mt-0.5 text-muted">
                                  {[
                                    marina.wetSlips != null
                                      ? `${marina.wetSlips} wet slips`
                                      : null,
                                    marina.dryStorage != null
                                      ? `${marina.dryStorage} dry storage`
                                      : null,
                                    marina.pumpout
                                      ? `Pumpout: ${marina.pumpout}${marina.pumpoutType ? ` (${marina.pumpoutType})` : ""}`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              )}
                              {marina.website && (
                                <p className="mt-0.5 font-medium">
                                  <a
                                    href={
                                      marina.website.startsWith("http")
                                        ? marina.website
                                        : `https://${marina.website}`
                                    }
                                    className="text-accent underline-offset-2 hover:underline"
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Facility website
                                  </a>
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted">
                      CVA pumpouts within{" "}
                      {result.cleanMarina.searchRadiusMiles} mi
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        result.cleanMarina.nearbyPumpoutCount > 0
                          ? "text-accent"
                          : "text-ok"
                      }`}
                    >
                      {result.cleanMarina.nearbyPumpoutCount}
                    </dd>
                  </div>
                  {result.cleanMarina.nearestPumpouts.length > 0 && (
                    <div>
                      <dt className="mb-1.5 text-muted">
                        Nearest CVA pumpouts
                        {result.cleanMarina.nearbyPumpoutCount >
                        result.cleanMarina.nearestPumpouts.length
                          ? ` (showing ${result.cleanMarina.nearestPumpouts.length} of ${result.cleanMarina.nearbyPumpoutCount})`
                          : ""}
                      </dt>
                      <dd>
                        <ul className="space-y-2">
                          {result.cleanMarina.nearestPumpouts.map((pumpout) => (
                            <li
                              key={`${pumpout.cleanVesselId ?? pumpout.address ?? pumpout.name}-${pumpout.distanceMiles}`}
                              className="rounded-md border border-border/70 px-3 py-2"
                            >
                              <p className="font-medium text-foreground">
                                {pumpout.name ??
                                  pumpout.address ??
                                  "CVA pumpout"}
                              </p>
                              <p className="mt-0.5 text-muted">
                                {pumpout.distanceMiles.toFixed(3)} mi
                                {pumpout.projectType
                                  ? ` · ${pumpout.projectType}`
                                  : ""}
                                {pumpout.waterbody
                                  ? ` · ${pumpout.waterbody}`
                                  : ""}
                              </p>
                              {(pumpout.address || pumpout.city) && (
                                <p className="mt-0.5 text-muted">
                                  {[pumpout.address, pumpout.city, pumpout.zip]
                                    .filter(Boolean)
                                    .join(", ")}
                                </p>
                              )}
                              {pumpout.coastalInland && (
                                <p className="mt-0.5 text-muted">
                                  {pumpout.coastalInland}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  <p className="text-xs text-muted">
                    Clean Marinas are FDEP-designated facilities meeting
                    environmental best-practice criteria. CVA pumpouts are
                    Clean Vessel Act–funded sewage pumpout locations.
                    Screening only — not a marina inspection or compliance
                    finding.
                  </p>
                  <SourceRows
                    source={result.cleanMarina.source}
                    retrievedAt={result.cleanMarina.retrievedAt}
                  />
                </>
              ) : (
                <p className="text-sm text-muted">
                  {result.cleanMarinaError ??
                    "Clean Marina / Clean Vessel Act data is unavailable for this location."}
                </p>
              )}
            </ResultSection>
          </dl>
        </article>
      )}
    </div>
  );
}
