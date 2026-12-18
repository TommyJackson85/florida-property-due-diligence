import {
  esriPolygonToGeoJson,
  type EsriGeometry,
  type MapPolygonGeoJson,
} from "@/lib/map/esri-geojson";
import { appUserAgent } from "@/lib/http/user-agent";

const EVAC_FEATURE_SERVER =
  "https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Evacuation_Zones_20230608/FeatureServer";

const DEFAULT_TIMEOUT_MS = 12_000;
const LAYER_NAME_PREFIX = "Evacuation_Zones";
/** Soften large zone polygons for the report map payload. */
const MAP_GEOMETRY_OFFSET = 0.0003;

const OUT_FIELDS = ["EZone", "County_Nam", "STATUS", "Region", "COUNTY_ZON"].join(
  ",",
);

export class EvacError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EvacError";
  }
}

export type EvacuationResult = {
  zone: string | null;
  county: string | null;
  region: string | null;
  orderStatus: string | null;
  inEvacuationZone: boolean;
  source: "Florida Know Your Zone (FDEM)";
  retrievedAt: string;
};

type EvacAttributes = {
  EZone?: string | null;
  County_Nam?: string | null;
  STATUS?: string | null;
  Region?: string | null;
  COUNTY_ZON?: string | null;
};

type EvacFeatureBundle = {
  result: EvacuationResult;
  polygon: MapPolygonGeoJson | null;
};

let cachedLayerId: number | null = null;

/** In-flight dedupe so attribute + polygon callers share one FeatureServer query. */
const inflightByPoint = new Map<string, Promise<EvacFeatureBundle>>();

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
      throw new EvacError(
        "The evacuation zone lookup timed out. Please try again in a moment.",
      );
    }
    throw new EvacError(
      "We couldn't reach the Florida evacuation zone service. Please try again later.",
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

function pointKey(lat: number, lon: number): string {
  return `${lat.toFixed(5)},${lon.toFixed(5)}`;
}

/**
 * Discover the evacuation zones layer ID from the FeatureServer directory
 * instead of hard-coding a layer index.
 */
export async function findEvacuationLayerId(
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<number> {
  if (cachedLayerId != null) {
    return cachedLayerId;
  }

  const url = `${EVAC_FEATURE_SERVER}?f=json`;

  let response: Response;
  try {
    response = await fetchWithTimeout(url, timeoutMs);
  } catch (error) {
    if (error instanceof EvacError) throw error;
    throw new EvacError(
      "We couldn't reach the Florida evacuation zone service. Please try again later.",
    );
  }

  if (!response.ok) {
    throw new EvacError(
      "The Florida evacuation zone service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new EvacError(
      "The Florida evacuation zone service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find((item) =>
    item.name.trim().toLowerCase().startsWith(LAYER_NAME_PREFIX.toLowerCase()),
  );

  if (!layer) {
    throw new EvacError(
      "Could not find the evacuation zones layer in the Florida Know Your Zone service directory.",
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
}

function emptyResult(retrievedAt: string): EvacuationResult {
  return {
    zone: null,
    county: null,
    region: null,
    orderStatus: null,
    inEvacuationZone: false,
    source: "Florida Know Your Zone (FDEM)",
    retrievedAt,
  };
}

/**
 * One Know Your Zone point query (attrs + geometry). Throws on service errors.
 * Valid empty intersection → inEvacuationZone false + null polygon (not an error).
 */
async function queryEvacuationFeature(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<EvacFeatureBundle> {
  const layerId = await findEvacuationLayerId(timeoutMs);

  const geometry = JSON.stringify({
    x: lon,
    y: lat,
    spatialReference: { wkid: 4326 },
  });

  const url = new URL(`${EVAC_FEATURE_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("returnZ", "false");
  url.searchParams.set("returnM", "false");
  url.searchParams.set("maxAllowableOffset", String(MAP_GEOMETRY_OFFSET));
  url.searchParams.set("f", "json");

  let response: Response;
  try {
    response = await fetchWithTimeout(url.toString(), timeoutMs);
  } catch (error) {
    if (error instanceof EvacError) throw error;
    throw new EvacError(
      "We couldn't reach the Florida evacuation zone service. Please try again later.",
    );
  }

  if (!response.ok) {
    throw new EvacError(
      "The Florida evacuation zone service returned an error. Please try again later.",
    );
  }

  let data: {
    error?: { message?: string };
    features?: Array<{
      attributes?: EvacAttributes;
      geometry?: EsriGeometry;
    }>;
  };

  try {
    data = await response.json();
  } catch {
    throw new EvacError(
      "The Florida evacuation zone service returned an unexpected response.",
    );
  }

  if (data.error) {
    throw new EvacError(
      data.error.message ??
        "The Florida evacuation zone service returned an error. Please try again later.",
    );
  }

  const retrievedAt = new Date().toISOString();
  const feature = data.features?.[0];
  const attrs = feature?.attributes;
  const zone = clean(attrs?.EZone);

  if (!attrs || !zone) {
    return { result: emptyResult(retrievedAt), polygon: null };
  }

  return {
    result: {
      zone,
      county: clean(attrs.County_Nam),
      region: clean(attrs.Region),
      orderStatus: clean(attrs.STATUS),
      inEvacuationZone: true,
      source: "Florida Know Your Zone (FDEM)",
      retrievedAt,
    },
    polygon: esriPolygonToGeoJson(feature?.geometry),
  };
}

function queryEvacuationFeatureShared(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<EvacFeatureBundle> {
  const key = `${pointKey(lat, lon)}:${timeoutMs}`;
  const existing = inflightByPoint.get(key);
  if (existing) return existing;

  const pending = queryEvacuationFeature(lat, lon, timeoutMs).finally(() => {
    inflightByPoint.delete(key);
  });
  inflightByPoint.set(key, pending);
  return pending;
}

/**
 * Look up Florida hurricane evacuation zone for a lat/lon.
 * Service errors throw EvacError. Locations outside mapped zones return
 * inEvacuationZone: false (not an error).
 */
export async function lookupEvacuationZone(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<EvacuationResult> {
  const { result } = await queryEvacuationFeatureShared(lat, lon, timeoutMs);
  return result;
}

/**
 * Soft map helper: intersecting Know Your Zone polygon as GeoJSON.
 * Shares the same FeatureServer query as lookupEvacuationZone when both run.
 * Never throws — returns null on any failure (report map is best-effort).
 */
export async function lookupEvacuationZonePolygon(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MapPolygonGeoJson | null> {
  try {
    const { result, polygon } = await queryEvacuationFeatureShared(
      lat,
      lon,
      timeoutMs,
    );
    if (!result.inEvacuationZone) return null;
    return polygon;
  } catch {
    return null;
  }
}
