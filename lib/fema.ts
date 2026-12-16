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
};

type EsriRing = number[][];
type EsriGeometry = {
  rings?: EsriRing[];
  type?: string;
};

/**
 * Convert Esri polygon rings (lon/lat) to GeoJSON Polygon or MultiPolygon.
 * Returns null when rings are missing or malformed.
 */
export function esriPolygonToGeoJson(
  geometry: EsriGeometry | null | undefined,
): { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] } | null {
  const rings = geometry?.rings;
  if (!rings || rings.length === 0) return null;

  const closed: number[][][] = [];
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    const coords = ring
      .filter((pt) => Array.isArray(pt) && pt.length >= 2)
      .map((pt) => [Number(pt[0]), Number(pt[1])] as number[]);
    if (coords.length < 3) continue;
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) {
      coords.push([first[0]!, first[1]!]);
    }
    closed.push(coords);
  }
  if (closed.length === 0) return null;

  // NFHL typically returns one exterior (+ optional holes) as multiple rings.
  // Treat as a single Polygon (first ring exterior, rest holes).
  return { type: "Polygon", coordinates: closed };
}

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
      return await fetch(url, { signal: controller.signal });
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

  return {
    floodZone,
    inSpecialFloodHazardArea,
    source: "FEMA National Flood Hazard Layer",
    retrievedAt: new Date().toISOString(),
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
): Promise<{
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
} | null> {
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
