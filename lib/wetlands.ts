import {
  esriPolygonToGeoJson,
  type EsriGeometry,
  type MapPolygonGeoJson,
} from "@/lib/map/esri-geojson";
import { appUserAgent } from "@/lib/http/user-agent";

const WETLANDS_MAP_SERVER =
  "https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 0.5;
const MAX_NEARBY = 5;
const WETLANDS_LAYER_NAME = "Wetlands";
/** Degrees of simplification for distance ranking (~100m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.001;

const OUT_FIELDS = ["ATTRIBUTE", "WETLAND_TYPE", "ACRES"].join(",");

export class WetlandsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WetlandsError";
  }
}

export type NearbyWetland = {
  wetlandType: string;
  attribute: string | null;
  acres: number | null;
  distanceMiles: number;
};

export type WetlandsResult = {
  searchRadiusMiles: number;
  inWetland: boolean;
  wetlandType: string | null;
  attribute: string | null;
  acres: number | null;
  nearbyCount: number;
  nearest: NearbyWetland[];
  source: "USFWS National Wetlands Inventory";
  retrievedAt: string;
};

type WetlandFeature = {
  attributes?: {
    ATTRIBUTE?: string | null;
    WETLAND_TYPE?: string | null;
    ACRES?: number | null;
  };
  geometry?: {
    rings?: number[][][];
  };
};

let cachedLayerId: number | undefined;

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": appUserAgent() },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new WetlandsError(
        "The wetlands lookup timed out. Please try again in a moment.",
      );
    }
    throw new WetlandsError(
      "We couldn't reach the National Wetlands Inventory service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function clean(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asFiniteNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const earthRadiusMiles = 3958.7613;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusMiles * Math.asin(Math.sqrt(a));
}

/** Approximate distance to a polygon using sampled ring vertices. */
function distanceToRingsMiles(
  lat: number,
  lon: number,
  rings: number[][][] | undefined,
): number | null {
  if (!rings?.length) return null;

  let min = Number.POSITIVE_INFINITY;
  for (const ring of rings) {
    if (!ring.length) continue;
    const step = Math.max(1, Math.floor(ring.length / 250));
    for (let i = 0; i < ring.length; i += step) {
      const point = ring[i];
      const x = point?.[0];
      const y = point?.[1];
      if (typeof x !== "number" || typeof y !== "number") continue;
      const distance = haversineMiles(lat, lon, y, x);
      if (distance < min) min = distance;
    }
  }

  return Number.isFinite(min) ? min : null;
}

async function findLayerId(timeoutMs: number): Promise<number> {
  if (cachedLayerId != null) return cachedLayerId;

  const response = await fetchWithTimeout(
    `${WETLANDS_MAP_SERVER}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new WetlandsError(
      "The National Wetlands Inventory service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new WetlandsError(
      "The National Wetlands Inventory service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) =>
      item.name.trim().toLowerCase() === WETLANDS_LAYER_NAME.toLowerCase(),
  );
  if (!layer) {
    throw new WetlandsError(
      `Could not find the "${WETLANDS_LAYER_NAME}" layer in the NWI service directory.`,
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
}

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new WetlandsError(
      "The National Wetlands Inventory service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new WetlandsError(
      "The National Wetlands Inventory service returned an unexpected response.",
    );
  }
}

async function lookupWetlandAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inWetland: boolean;
  wetlandType: string | null;
  attribute: string | null;
  acres: number | null;
}> {
  const layerId = await findLayerId(timeoutMs);
  const url = new URL(`${WETLANDS_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new WetlandsError(
      data.error.message ??
        "The National Wetlands Inventory service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as WetlandFeature | null;
  if (!feature) {
    return {
      inWetland: false,
      wetlandType: null,
      attribute: null,
      acres: null,
    };
  }

  return {
    inWetland: true,
    wetlandType: clean(feature.attributes?.WETLAND_TYPE),
    attribute: clean(feature.attributes?.ATTRIBUTE),
    acres: asFiniteNumber(feature.attributes?.ACRES),
  };
}

async function lookupNearbyWetlands(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyWetland[] }> {
  const layerId = await findLayerId(timeoutMs);
  const url = new URL(`${WETLANDS_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new WetlandsError(
      data.error.message ??
        "The National Wetlands Inventory service returned an error. Please try again later.",
    );
  }

  const scored: NearbyWetland[] = [];
  for (const feature of (data.features ?? []) as WetlandFeature[]) {
    const wetlandType = clean(feature.attributes?.WETLAND_TYPE);
    if (!wetlandType) continue;

    const distanceMiles = distanceToRingsMiles(
      lat,
      lon,
      feature.geometry?.rings,
    );
    // Point-in-polygon hits may have distance ~0 after simplification; keep them.
    const distance =
      distanceMiles == null
        ? SEARCH_RADIUS_MILES
        : Math.max(0, Math.round(distanceMiles * 1000) / 1000);
    if (distance > SEARCH_RADIUS_MILES + 0.05) continue;

    scored.push({
      wetlandType,
      attribute: clean(feature.attributes?.ATTRIBUTE),
      acres: asFiniteNumber(feature.attributes?.ACRES),
      distanceMiles: Math.min(distance, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up USFWS NWI wetland intersection and nearby wetlands within 0.5 mile.
 */
export async function lookupWetlands(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<WetlandsResult> {
  const [atPoint, nearby] = await Promise.all([
    lookupWetlandAtPoint(lat, lon, timeoutMs),
    lookupNearbyWetlands(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inWetland: atPoint.inWetland,
    wetlandType: atPoint.wetlandType,
    attribute: atPoint.attribute,
    acres: atPoint.acres,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    source: "USFWS National Wetlands Inventory",
    retrievedAt: new Date().toISOString(),
  };
}

/**
 * Soft map helper: nearest NWI wetland polygon within 0.5 mi (or on-point).
 * Never throws — returns null on any failure (report map is best-effort).
 */
export async function lookupWetlandPolygon(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MapPolygonGeoJson | null> {
  try {
    const layerId = await findLayerId(timeoutMs);
    const url = new URL(`${WETLANDS_MAP_SERVER}/${layerId}/query`);
    url.searchParams.set("geometry", `${lon},${lat}`);
    url.searchParams.set("geometryType", "esriGeometryPoint");
    url.searchParams.set("inSR", "4326");
    url.searchParams.set("outSR", "4326");
    url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
    url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
    url.searchParams.set("units", "esriSRUnit_StatuteMile");
    url.searchParams.set("outFields", OUT_FIELDS);
    url.searchParams.set("returnGeometry", "true");
    url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
    url.searchParams.set("resultRecordCount", "5");
    url.searchParams.set("f", "json");

    const data = await queryJson(url.toString(), timeoutMs);
    if (data.error) return null;

    type Scored = { distance: number; geometry?: EsriGeometry };
    const scored: Scored[] = [];
    for (const feature of (data.features ?? []) as WetlandFeature[]) {
      const wetlandType = clean(feature.attributes?.WETLAND_TYPE);
      if (!wetlandType) continue;
      const distanceMiles = distanceToRingsMiles(
        lat,
        lon,
        feature.geometry?.rings,
      );
      const distance =
        distanceMiles == null
          ? SEARCH_RADIUS_MILES
          : Math.max(0, distanceMiles);
      if (distance > SEARCH_RADIUS_MILES + 0.05) continue;
      scored.push({
        distance,
        geometry: feature.geometry as EsriGeometry | undefined,
      });
    }
    scored.sort((a, b) => a.distance - b.distance);
    const best = scored[0];
    if (!best) return null;
    return esriPolygonToGeoJson(best.geometry);
  } catch {
    return null;
  }
}
