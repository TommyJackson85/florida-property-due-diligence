import { appUserAgent } from "@/lib/http/user-agent";

const OFW_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/OFW/MapServer";

const OFW_LAYER_ID = 0;
const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 1;
const MAX_NEARBY = 5;
/** Degrees of simplification for distance ranking (~50m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.0005;

const OUT_FIELDS = [
  "NAME",
  "ALT_NAME",
  "TYPE",
  "MANAGED_AREA_TYPES",
  "RULE_ID",
  "OFW_DATE",
].join(",");

export class OfwError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfwError";
  }
}

export type NearbyOfw = {
  name: string;
  type: string | null;
  ruleId: string | null;
  designated: string | null;
  distanceMiles: number;
};

export type OfwResult = {
  searchRadiusMiles: number;
  inOutstandingFloridaWater: boolean;
  name: string | null;
  altName: string | null;
  type: string | null;
  managedAreaTypes: string | null;
  ruleId: string | null;
  designated: string | null;
  nearbyCount: number;
  nearest: NearbyOfw[];
  source: "FDEP Outstanding Florida Waters";
  retrievedAt: string;
};

type OfwFeature = {
  attributes?: {
    NAME?: string | null;
    ALT_NAME?: string | null;
    TYPE?: string | null;
    MANAGED_AREA_TYPES?: string | null;
    RULE_ID?: string | null;
    OFW_DATE?: string | null;
  };
  geometry?: {
    rings?: number[][][];
  };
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
      throw new OfwError(
        "The Outstanding Florida Waters lookup timed out. Please try again in a moment.",
      );
    }
    throw new OfwError(
      "We couldn't reach the FDEP Outstanding Florida Waters service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function clean(value: string | null | undefined): string | null {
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new OfwError(
      "The FDEP Outstanding Florida Waters service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new OfwError(
      "The FDEP Outstanding Florida Waters service returned an unexpected response.",
    );
  }
}

async function lookupOfwAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inOutstandingFloridaWater: boolean;
  name: string | null;
  altName: string | null;
  type: string | null;
  managedAreaTypes: string | null;
  ruleId: string | null;
  designated: string | null;
}> {
  const url = new URL(`${OFW_MAP_SERVER}/${OFW_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new OfwError(
      data.error.message ??
        "The FDEP Outstanding Florida Waters service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as OfwFeature | null;
  if (!feature) {
    return {
      inOutstandingFloridaWater: false,
      name: null,
      altName: null,
      type: null,
      managedAreaTypes: null,
      ruleId: null,
      designated: null,
    };
  }

  return {
    inOutstandingFloridaWater: true,
    name: clean(feature.attributes?.NAME),
    altName: clean(feature.attributes?.ALT_NAME),
    type: clean(feature.attributes?.TYPE),
    managedAreaTypes: clean(feature.attributes?.MANAGED_AREA_TYPES),
    ruleId: clean(feature.attributes?.RULE_ID),
    designated: clean(feature.attributes?.OFW_DATE),
  };
}

async function lookupNearbyOfw(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyOfw[] }> {
  const url = new URL(`${OFW_MAP_SERVER}/${OFW_LAYER_ID}/query`);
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
    throw new OfwError(
      data.error.message ??
        "The FDEP Outstanding Florida Waters service returned an error. Please try again later.",
    );
  }

  const scored: NearbyOfw[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as OfwFeature[]) {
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

    const type = clean(feature.attributes?.TYPE);
    const key = `${name}|${type ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      type,
      ruleId: clean(feature.attributes?.RULE_ID),
      designated: clean(feature.attributes?.OFW_DATE),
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
 * Look up FDEP Outstanding Florida Waters at a point and nearby OFWs within 1 mile.
 */
export async function lookupOfw(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<OfwResult> {
  const [atPoint, nearby] = await Promise.all([
    lookupOfwAtPoint(lat, lon, timeoutMs),
    lookupNearbyOfw(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inOutstandingFloridaWater: atPoint.inOutstandingFloridaWater,
    name: atPoint.name,
    altName: atPoint.altName,
    type: atPoint.type,
    managedAreaTypes: atPoint.managedAreaTypes,
    ruleId: atPoint.ruleId,
    designated: atPoint.designated,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    source: "FDEP Outstanding Florida Waters",
    retrievedAt: new Date().toISOString(),
  };
}
