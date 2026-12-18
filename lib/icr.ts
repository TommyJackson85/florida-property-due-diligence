import { appUserAgent } from "@/lib/http/user-agent";

const ICR_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/DWM_WASTE_ICR_BACKG/MapServer";

const ICR_LAYER_ID = 12;

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 2;
const MAX_NEARBY = 5;
/** Degrees of simplification for distance ranking (~50m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.0005;

const OUT_FIELDS = [
  "PRIMARY_FACILITY_NAME",
  "PRIMARY_SITE_NAME",
  "PRIMARY_SITE_ADDRESS_LINE_1",
  "PRIMARY_SITE_CITY",
  "BOUNDARY_RESTRICTIONS",
  "BOUNDARY_CONTAMINATIONS",
  "BOUNDARY_CONTAMINATED_MEDIA",
  "BOUNDARY_MECHANISM_TYPES",
  "BOUNDARY_CONTROL_ID",
].join(",");

export class IcrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IcrError";
  }
}

export type NearbyInstitutionalControl = {
  name: string;
  address: string | null;
  city: string | null;
  restrictions: string | null;
  contaminations: string | null;
  media: string | null;
  mechanism: string | null;
  controlId: string | null;
  distanceMiles: number;
};

export type IcrResult = {
  searchRadiusMiles: number;
  inInstitutionalControl: boolean;
  siteName: string | null;
  restrictions: string | null;
  contaminations: string | null;
  media: string | null;
  mechanism: string | null;
  nearbyCount: number;
  nearest: NearbyInstitutionalControl[];
  source: "FDEP Institutional Controls Registry";
  retrievedAt: string;
};

type IcrFeature = {
  attributes?: {
    PRIMARY_FACILITY_NAME?: string | null;
    PRIMARY_SITE_NAME?: string | null;
    PRIMARY_SITE_ADDRESS_LINE_1?: string | null;
    PRIMARY_SITE_CITY?: string | null;
    BOUNDARY_RESTRICTIONS?: string | null;
    BOUNDARY_CONTAMINATIONS?: string | null;
    BOUNDARY_CONTAMINATED_MEDIA?: string | null;
    BOUNDARY_MECHANISM_TYPES?: string | null;
    BOUNDARY_CONTROL_ID?: string | null;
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
      throw new IcrError(
        "The institutional controls lookup timed out. Please try again in a moment.",
      );
    }
    throw new IcrError(
      "We couldn't reach the FDEP Institutional Controls Registry. Please try again later.",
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

function siteName(attrs: IcrFeature["attributes"] | undefined): string | null {
  return (
    clean(attrs?.PRIMARY_FACILITY_NAME) ?? clean(attrs?.PRIMARY_SITE_NAME)
  );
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
    throw new IcrError(
      "The FDEP Institutional Controls Registry returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new IcrError(
      "The FDEP Institutional Controls Registry returned an unexpected response.",
    );
  }
}

async function lookupIcrAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inInstitutionalControl: boolean;
  siteName: string | null;
  restrictions: string | null;
  contaminations: string | null;
  media: string | null;
  mechanism: string | null;
}> {
  const url = new URL(`${ICR_MAP_SERVER}/${ICR_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new IcrError(
      data.error.message ??
        "The FDEP Institutional Controls Registry returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as IcrFeature | null;
  if (!feature) {
    return {
      inInstitutionalControl: false,
      siteName: null,
      restrictions: null,
      contaminations: null,
      media: null,
      mechanism: null,
    };
  }

  return {
    inInstitutionalControl: true,
    siteName: siteName(feature.attributes),
    restrictions: clean(feature.attributes?.BOUNDARY_RESTRICTIONS),
    contaminations: clean(feature.attributes?.BOUNDARY_CONTAMINATIONS),
    media: clean(feature.attributes?.BOUNDARY_CONTAMINATED_MEDIA),
    mechanism: clean(feature.attributes?.BOUNDARY_MECHANISM_TYPES),
  };
}

async function lookupNearbyIcr(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyInstitutionalControl[] }> {
  const url = new URL(`${ICR_MAP_SERVER}/${ICR_LAYER_ID}/query`);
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
    throw new IcrError(
      data.error.message ??
        "The FDEP Institutional Controls Registry returned an error. Please try again later.",
    );
  }

  const scored: NearbyInstitutionalControl[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as IcrFeature[]) {
    const name = siteName(feature.attributes);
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

    const controlId = clean(feature.attributes?.BOUNDARY_CONTROL_ID);
    const key = `${controlId ?? ""}|${name}|${distance}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      address: clean(feature.attributes?.PRIMARY_SITE_ADDRESS_LINE_1),
      city: clean(feature.attributes?.PRIMARY_SITE_CITY),
      restrictions: clean(feature.attributes?.BOUNDARY_RESTRICTIONS),
      contaminations: clean(feature.attributes?.BOUNDARY_CONTAMINATIONS),
      media: clean(feature.attributes?.BOUNDARY_CONTAMINATED_MEDIA),
      mechanism: clean(feature.attributes?.BOUNDARY_MECHANISM_TYPES),
      controlId,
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
 * Look up FDEP Institutional Controls Registry polygons at a point and nearby
 * controls within 2 miles.
 */
export async function lookupIcr(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<IcrResult> {
  const [atPoint, nearby] = await Promise.all([
    lookupIcrAtPoint(lat, lon, timeoutMs),
    lookupNearbyIcr(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inInstitutionalControl: atPoint.inInstitutionalControl,
    siteName: atPoint.siteName,
    restrictions: atPoint.restrictions,
    contaminations: atPoint.contaminations,
    media: atPoint.media,
    mechanism: atPoint.mechanism,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    source: "FDEP Institutional Controls Registry",
    retrievedAt: new Date().toISOString(),
  };
}
