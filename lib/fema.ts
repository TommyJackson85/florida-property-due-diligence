import {
  esriPolygonToGeoJson,
  type EsriGeometry,
  type MapPolygonGeoJson,
} from "@/lib/map/esri-geojson";
import { appUserAgent } from "@/lib/http/user-agent";
import { formatFirmEffectiveDate } from "@/lib/report/attribution";

export { esriPolygonToGeoJson } from "@/lib/map/esri-geojson";

const NFHL_MAP_SERVER =
  "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer";

const DEFAULT_TIMEOUT_MS = 12_000;
const FLOOD_ZONE_LAYER_NAME = "Flood Hazard Zones";
/** Known NFHL Flood Hazard Zones layer when the MapServer directory is unreachable. */
const FLOOD_ZONE_LAYER_ID_FALLBACK = 28;
const FETCH_ATTEMPTS = 5;

export class FemaError extends Error {
  /** HTTP-ish status hint for the API route (400/404 client, 502 upstream). */
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "FemaError";
    this.status = status;
  }
}

let cachedFloodHazardLayerId: number | undefined;

export type FloodHazardResult = {
  floodZone: string;
  inSpecialFloodHazardArea: boolean;
  source: "FEMA National Flood Hazard Layer";
  retrievedAt: string;
  /** FIRM panel EFF_DATE as YYYY-MM-DD, or null when the panel query has no date. */
  firmPanelEffectiveDate: string | null;
};

const FIRM_PANELS_LAYER_NAME = "FIRM Panels";
const FIRM_PANELS_LAYER_ID_FALLBACK = 3;
let cachedFirmPanelsLayerId: number | undefined;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": appUserAgent("nfhl"),
        },
      });
    } catch (error) {
      lastError = error;
      if (attempt < FETCH_ATTEMPTS) {
        await sleep(250 * attempt);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastError instanceof Error && lastError.name === "AbortError") {
    throw new FemaError(
      "The flood hazard lookup timed out. Please try again in a moment.",
      502,
    );
  }
  throw new FemaError(
    "We couldn't reach the FEMA flood hazard service. Please try again later.",
    502,
  );
}

/**
 * Discover the Flood Hazard Zones layer ID from the NFHL MapServer directory
 * instead of hard-coding a layer index. Falls back to layer 28 if the
 * directory call fails (hazards.fema.gov is occasionally flaky).
 */
export async function findFloodHazardZonesLayerId(
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<number> {
  if (cachedFloodHazardLayerId != null) {
    return cachedFloodHazardLayerId;
  }

  const url = `${NFHL_MAP_SERVER}?f=json`;

  try {
    const response = await fetchWithTimeout(url, timeoutMs);
    if (response.ok) {
      const data = (await response.json()) as {
        layers?: Array<{ id: number; name: string }>;
      };
      const layer = data.layers?.find(
        (item) =>
          item.name.trim().toLowerCase() === FLOOD_ZONE_LAYER_NAME.toLowerCase(),
      );
      if (layer) {
        cachedFloodHazardLayerId = layer.id;
        return layer.id;
      }
    }
  } catch {
    // Fall through to known layer id.
  }

  cachedFloodHazardLayerId = FLOOD_ZONE_LAYER_ID_FALLBACK;
  return FLOOD_ZONE_LAYER_ID_FALLBACK;
}

async function findFirmPanelsLayerId(
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<number> {
  if (cachedFirmPanelsLayerId != null) {
    return cachedFirmPanelsLayerId;
  }

  const url = `${NFHL_MAP_SERVER}?f=json`;
  try {
    const response = await fetchWithTimeout(url, timeoutMs);
    if (response.ok) {
      const data = (await response.json()) as {
        layers?: Array<{ id: number; name: string }>;
      };
      const layer = data.layers?.find(
        (item) =>
          item.name.trim().toLowerCase() === FIRM_PANELS_LAYER_NAME.toLowerCase(),
      );
      if (layer) {
        cachedFirmPanelsLayerId = layer.id;
        return layer.id;
      }
    }
  } catch {
    // Fall through to known layer id.
  }

  cachedFirmPanelsLayerId = FIRM_PANELS_LAYER_ID_FALLBACK;
  return FIRM_PANELS_LAYER_ID_FALLBACK;
}

/**
 * Soft FIRM panel effective-date lookup. Never throws — missing dates stay unknown.
 */
export async function lookupFirmPanelEffectiveDate(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<string | null> {
  try {
    const layerId = await findFirmPanelsLayerId(timeoutMs);
    const url = new URL(`${NFHL_MAP_SERVER}/${layerId}/query`);
    url.searchParams.set("geometry", `${lon},${lat}`);
    url.searchParams.set("geometryType", "esriGeometryPoint");
    url.searchParams.set("inSR", "4326");
    url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
    url.searchParams.set("outFields", "EFF_DATE");
    url.searchParams.set("returnGeometry", "false");
    url.searchParams.set("f", "json");

    const response = await fetchWithTimeout(url.toString(), timeoutMs);
    if (!response.ok) return null;
    const data = (await response.json()) as {
      error?: unknown;
      features?: Array<{ attributes?: { EFF_DATE?: unknown } }>;
    };
    if (data.error) return null;
    for (const feature of data.features ?? []) {
      const formatted = formatFirmEffectiveDate(feature.attributes?.EFF_DATE);
      if (formatted) return formatted;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Point-in-polygon query against FEMA NFHL Flood Hazard Zones.
 */
export async function lookupFloodHazard(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<FloodHazardResult> {
  const layerId = await findFloodHazardZonesLayerId(timeoutMs);

  const url = new URL(`${NFHL_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", "FLD_ZONE,SFHA_TF");
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  let response: Response;
  try {
    response = await fetchWithTimeout(url.toString(), timeoutMs);
  } catch (error) {
    if (error instanceof FemaError) throw error;
    throw new FemaError(
      "We couldn't reach the FEMA flood hazard service. Please try again later.",
    );
  }

  if (!response.ok) {
    throw new FemaError(
      "The FEMA flood hazard service returned an error. Please try again later.",
      502,
    );
  }

  let data: {
    error?: { message?: string };
    features?: Array<{
      attributes?: { FLD_ZONE?: string | null; SFHA_TF?: string | null };
    }>;
  };

  try {
    data = await response.json();
  } catch {
    throw new FemaError(
      "The FEMA flood hazard service returned an unexpected response.",
      502,
    );
  }

  if (data.error) {
    throw new FemaError(
      data.error.message ??
        "The FEMA flood hazard service returned an error. Please try again later.",
      502,
    );
  }

  const feature = data.features?.[0];
  if (!feature?.attributes) {
    throw new FemaError(
      "No flood hazard zone data was found for this location.",
      404,
    );
  }

  const floodZone = feature.attributes.FLD_ZONE?.trim();
  if (!floodZone) {
    throw new FemaError(
      "No flood hazard zone data was found for this location.",
      404,
    );
  }

  const sfha = (feature.attributes.SFHA_TF ?? "").trim().toUpperCase();
  const inSpecialFloodHazardArea =
    sfha === "T" || sfha === "TRUE" || sfha === "Y";

  const firmPanelEffectiveDate = await lookupFirmPanelEffectiveDate(
    lat,
    lon,
    timeoutMs,
  );

  return {
    floodZone,
    inSpecialFloodHazardArea,
    source: "FEMA National Flood Hazard Layer",
    retrievedAt: new Date().toISOString(),
    firmPanelEffectiveDate,
  };
}

/**
 * Soft map helper: intersecting Flood Hazard Zone polygon as GeoJSON.
 * Never throws — returns null on any failure (report map is best-effort).
 */
export async function lookupFloodZonePolygon(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MapPolygonGeoJson | null> {
  try {
    const layerId = await findFloodHazardZonesLayerId(timeoutMs);
    const url = new URL(`${NFHL_MAP_SERVER}/${layerId}/query`);
    url.searchParams.set("geometry", `${lon},${lat}`);
    url.searchParams.set("geometryType", "esriGeometryPoint");
    url.searchParams.set("inSR", "4326");
    url.searchParams.set("outSR", "4326");
    url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
    url.searchParams.set("outFields", "FLD_ZONE");
    url.searchParams.set("returnGeometry", "true");
    url.searchParams.set("f", "json");

    const response = await fetchWithTimeout(url.toString(), timeoutMs);
    if (!response.ok) return null;

    const data = (await response.json()) as {
      error?: unknown;
      features?: Array<{ geometry?: EsriGeometry }>;
    };
    if (data.error) return null;
    return esriPolygonToGeoJson(data.features?.[0]?.geometry);
  } catch {
    return null;
  }
}
