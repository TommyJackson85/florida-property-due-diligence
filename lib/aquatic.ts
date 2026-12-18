import { appUserAgent } from "@/lib/http/user-agent";

const AQUATIC_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/AQUATIC_PRESERVES/MapServer";

const PRESERVE_LAYER_ID = 0;
const BEACH_ACCESS_LAYER_ID = 1;

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 1;
const MAX_NEARBY = 5;
const GEOMETRY_SIMPLIFY_OFFSET = 0.0005;

const PRESERVE_OUT_FIELDS = [
  "NAME",
  "COUNTIES",
  "REGION",
  "ACRES",
  "STATE_WEBPAGE_LINK",
  "SHORT_DESCRIPTION_SUMMARY",
].join(",");

const BEACH_OUT_FIELDS = [
  "ACCESS_NAME",
  "BEACH_OR_CITY_NAME",
  "LOCATION_ADDRESS",
  "ACCESS_STATUS",
  "COUNTY",
  "SITE_ID",
].join(",");

export class AquaticError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AquaticError";
  }
}

export type NearbyAquaticPreserve = {
  name: string;
  counties: string | null;
  region: string | null;
  acres: number | null;
  url: string | null;
  distanceMiles: number;
};

export type NearbyBeachAccess = {
  name: string;
  city: string | null;
  address: string | null;
  accessStatus: string | null;
  county: string | null;
  distanceMiles: number;
};

export type AquaticResult = {
  searchRadiusMiles: number;
  inAquaticPreserve: boolean;
  name: string | null;
  counties: string | null;
  region: string | null;
  acres: number | null;
  url: string | null;
  summary: string | null;
  nearbyPreserveCount: number;
  nearestPreserves: NearbyAquaticPreserve[];
  nearbyBeachAccessCount: number;
  nearestBeachAccess: NearbyBeachAccess[];
  source: "FDEP Aquatic Preserves";
  retrievedAt: string;
};

type PreserveFeature = {
  attributes?: {
    NAME?: string | null;
    COUNTIES?: string | null;
    REGION?: string | null;
    ACRES?: number | null;
    STATE_WEBPAGE_LINK?: string | null;
    SHORT_DESCRIPTION_SUMMARY?: string | null;
  };
  geometry?: { rings?: number[][][] };
};

type BeachFeature = {
  attributes?: {
    ACCESS_NAME?: string | null;
    BEACH_OR_CITY_NAME?: string | null;
    LOCATION_ADDRESS?: string | null;
    ACCESS_STATUS?: string | null;
    COUNTY?: string | null;
    SITE_ID?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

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
      throw new AquaticError(
        "The aquatic preserve lookup timed out. Please try again in a moment.",
      );
    }
    throw new AquaticError(
      "We couldn't reach the FDEP aquatic preserve service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function clean(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new AquaticError(
      "The FDEP aquatic preserve service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new AquaticError(
      "The FDEP aquatic preserve service returned an unexpected response.",
    );
  }
}

async function lookupPreserveAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inAquaticPreserve: boolean;
  name: string | null;
  counties: string | null;
  region: string | null;
  acres: number | null;
  url: string | null;
  summary: string | null;
}> {
  const url = new URL(`${AQUATIC_MAP_SERVER}/${PRESERVE_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", PRESERVE_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new AquaticError(
      data.error.message ??
        "The FDEP aquatic preserve service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as PreserveFeature | null;
  if (!feature) {
    return {
      inAquaticPreserve: false,
      name: null,
      counties: null,
      region: null,
      acres: null,
      url: null,
      summary: null,
    };
  }

  const acres = feature.attributes?.ACRES;
  return {
    inAquaticPreserve: true,
    name: clean(feature.attributes?.NAME),
    counties: clean(feature.attributes?.COUNTIES),
    region: clean(feature.attributes?.REGION),
    acres: typeof acres === "number" && Number.isFinite(acres) ? acres : null,
    url: clean(feature.attributes?.STATE_WEBPAGE_LINK),
    summary: clean(feature.attributes?.SHORT_DESCRIPTION_SUMMARY),
  };
}

async function lookupNearbyPreserves(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyPreserveCount: number;
  nearestPreserves: NearbyAquaticPreserve[];
}> {
  const url = new URL(`${AQUATIC_MAP_SERVER}/${PRESERVE_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", PRESERVE_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new AquaticError(
      data.error.message ??
        "The FDEP aquatic preserve service returned an error. Please try again later.",
    );
  }

  const scored: NearbyAquaticPreserve[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as PreserveFeature[]) {
    const name = clean(feature.attributes?.NAME);
    if (!name) continue;

    const distanceMiles = distanceToRingsMiles(
      lat,
      lon,
      feature.geometry?.rings,
    );
    const distance =
      distanceMiles == null
        ? SEARCH_RADIUS_MILES
        : Math.max(0, Math.round(distanceMiles * 1000) / 1000);
    if (distance > SEARCH_RADIUS_MILES + 0.05) continue;

    if (seen.has(name)) continue;
    seen.add(name);

    const acres = feature.attributes?.ACRES;
    scored.push({
      name,
      counties: clean(feature.attributes?.COUNTIES),
      region: clean(feature.attributes?.REGION),
      acres: typeof acres === "number" && Number.isFinite(acres) ? acres : null,
      url: clean(feature.attributes?.STATE_WEBPAGE_LINK),
      distanceMiles: Math.min(distance, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyPreserveCount: scored.length,
    nearestPreserves: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupNearbyBeachAccess(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyBeachAccessCount: number;
  nearestBeachAccess: NearbyBeachAccess[];
}> {
  const url = new URL(`${AQUATIC_MAP_SERVER}/${BEACH_ACCESS_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", BEACH_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new AquaticError(
      data.error.message ??
        "The FDEP aquatic preserve service returned an error. Please try again later.",
    );
  }

  const scored: NearbyBeachAccess[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as BeachFeature[]) {
    const name = clean(feature.attributes?.ACCESS_NAME);
    if (!name) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > SEARCH_RADIUS_MILES + 0.05) continue;

    const siteId = clean(feature.attributes?.SITE_ID);
    const key = siteId ?? `${name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      city: clean(feature.attributes?.BEACH_OR_CITY_NAME),
      address: clean(feature.attributes?.LOCATION_ADDRESS),
      accessStatus: clean(feature.attributes?.ACCESS_STATUS),
      county: clean(feature.attributes?.COUNTY),
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyBeachAccessCount: scored.length,
    nearestBeachAccess: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP aquatic preserves at a point, nearby preserves within 1 mile,
 * and public beach access sites within 1 mile.
 */
export async function lookupAquatic(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<AquaticResult> {
  const [atPoint, nearby, beaches] = await Promise.all([
    lookupPreserveAtPoint(lat, lon, timeoutMs),
    lookupNearbyPreserves(lat, lon, timeoutMs),
    lookupNearbyBeachAccess(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inAquaticPreserve: atPoint.inAquaticPreserve,
    name: atPoint.name,
    counties: atPoint.counties,
    region: atPoint.region,
    acres: atPoint.acres,
    url: atPoint.url,
    summary: atPoint.summary,
    nearbyPreserveCount: nearby.nearbyPreserveCount,
    nearestPreserves: nearby.nearestPreserves,
    nearbyBeachAccessCount: beaches.nearbyBeachAccessCount,
    nearestBeachAccess: beaches.nearestBeachAccess,
    source: "FDEP Aquatic Preserves",
    retrievedAt: new Date().toISOString(),
  };
}
