import { appUserAgent } from "@/lib/http/user-agent";

const IMPAIRED_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/IMPAIRED_WATERS/MapServer";

const IMPAIRED_LAYER_ID = 14;

const DEFAULT_TIMEOUT_MS = 20_000;
const SEARCH_RADIUS_MILES = 1;
const MAX_NEARBY = 5;
/** Degrees of simplification for distance ranking (~50m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.0005;

const OUT_FIELDS = [
  "WBID",
  "WATERBODY_NAME",
  "WATERBODY_TYPE",
  "WATERBODY_CLASS",
  "PARAMETER_IWR",
  "PARAMETER_GROUP",
  "ASSESSMENT_STATUS",
  "CYCLE",
  "GROUP_NAME",
  "IMPAIRMENT_TYPE",
].join(",");

export class ImpairedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImpairedError";
  }
}

export type NearbyImpairedWater = {
  name: string;
  wbid: string | null;
  waterbodyType: string | null;
  waterbodyClass: string | null;
  assessmentStatus: string | null;
  parameters: string[];
  distanceMiles: number;
};

export type ImpairedResult = {
  searchRadiusMiles: number;
  inImpairedWater: boolean;
  wbid: string | null;
  waterbodyName: string | null;
  waterbodyType: string | null;
  waterbodyClass: string | null;
  assessmentStatus: string | null;
  assessmentCycle: string | null;
  planningGroup: string | null;
  parameters: string[];
  nearbyCount: number;
  nearest: NearbyImpairedWater[];
  source: "FDEP Impaired Waters";
  retrievedAt: string;
};

type ImpairedFeature = {
  attributes?: {
    WBID?: string | null;
    WATERBODY_NAME?: string | null;
    WATERBODY_TYPE?: string | null;
    WATERBODY_CLASS?: string | null;
    PARAMETER_IWR?: string | null;
    PARAMETER_GROUP?: string | null;
    ASSESSMENT_STATUS?: string | null;
    CYCLE?: string | null;
    GROUP_NAME?: string | null;
    IMPAIRMENT_TYPE?: string | null;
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
      throw new ImpairedError(
        "The impaired waters lookup timed out. Please try again in a moment.",
      );
    }
    throw new ImpairedError(
      "We couldn't reach the FDEP Impaired Waters service. Please try again later.",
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

function unique(values: Array<string | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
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
    throw new ImpairedError(
      "The FDEP Impaired Waters service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ImpairedError(
      "The FDEP Impaired Waters service returned an unexpected response.",
    );
  }
}

async function lookupImpairedAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inImpairedWater: boolean;
  wbid: string | null;
  waterbodyName: string | null;
  waterbodyType: string | null;
  waterbodyClass: string | null;
  assessmentStatus: string | null;
  assessmentCycle: string | null;
  planningGroup: string | null;
  parameters: string[];
}> {
  const url = new URL(`${IMPAIRED_MAP_SERVER}/${IMPAIRED_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ImpairedError(
      data.error.message ??
        "The FDEP Impaired Waters service returned an error. Please try again later.",
    );
  }

  const features = (data.features ?? []) as ImpairedFeature[];
  if (features.length === 0) {
    return {
      inImpairedWater: false,
      wbid: null,
      waterbodyName: null,
      waterbodyType: null,
      waterbodyClass: null,
      assessmentStatus: null,
      assessmentCycle: null,
      planningGroup: null,
      parameters: [],
    };
  }

  const first = features[0]?.attributes;
  const statuses = unique(
    features.map((feature) => clean(feature.attributes?.ASSESSMENT_STATUS)),
  );
  const impaired = statuses.some((status) => /impair/i.test(status));

  return {
    inImpairedWater: impaired,
    wbid: clean(first?.WBID),
    waterbodyName: clean(first?.WATERBODY_NAME),
    waterbodyType: clean(first?.WATERBODY_TYPE),
    waterbodyClass: clean(first?.WATERBODY_CLASS),
    assessmentStatus: statuses[0] ?? null,
    assessmentCycle: clean(first?.CYCLE),
    planningGroup: clean(first?.GROUP_NAME),
    parameters: unique(
      features.map((feature) => clean(feature.attributes?.PARAMETER_IWR)),
    ),
  };
}

async function lookupNearbyImpaired(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyImpairedWater[] }> {
  const url = new URL(`${IMPAIRED_MAP_SERVER}/${IMPAIRED_LAYER_ID}/query`);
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
    throw new ImpairedError(
      data.error.message ??
        "The FDEP Impaired Waters service returned an error. Please try again later.",
    );
  }

  const grouped = new Map<
    string,
    NearbyImpairedWater & { parameterSet: Set<string> }
  >();

  for (const feature of (data.features ?? []) as ImpairedFeature[]) {
    const name = clean(feature.attributes?.WATERBODY_NAME);
    const wbid = clean(feature.attributes?.WBID);
    if (!name && !wbid) continue;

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

    const key = wbid ?? name ?? "";
    const parameter = clean(feature.attributes?.PARAMETER_IWR);
    const existing = grouped.get(key);
    if (existing) {
      existing.distanceMiles = Math.min(existing.distanceMiles, distance);
      if (parameter) existing.parameterSet.add(parameter);
      continue;
    }

    grouped.set(key, {
      name: name ?? wbid ?? "Impaired waterbody",
      wbid,
      waterbodyType: clean(feature.attributes?.WATERBODY_TYPE),
      waterbodyClass: clean(feature.attributes?.WATERBODY_CLASS),
      assessmentStatus: clean(feature.attributes?.ASSESSMENT_STATUS),
      parameters: [],
      distanceMiles: Math.min(distance, SEARCH_RADIUS_MILES),
      parameterSet: new Set(parameter ? [parameter] : []),
    });
  }

  const scored = [...grouped.values()].map((item) => ({
    name: item.name,
    wbid: item.wbid,
    waterbodyType: item.waterbodyType,
    waterbodyClass: item.waterbodyClass,
    assessmentStatus: item.assessmentStatus,
    parameters: [...item.parameterSet],
    distanceMiles: item.distanceMiles,
  }));

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP Impaired Waters (IWR / TMDL verified list) at a point and
 * nearby impaired waterbodies within 1 mile.
 */
export async function lookupImpairedWaters(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ImpairedResult> {
  const [atPoint, nearby] = await Promise.all([
    lookupImpairedAtPoint(lat, lon, timeoutMs),
    lookupNearbyImpaired(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inImpairedWater: atPoint.inImpairedWater,
    wbid: atPoint.wbid,
    waterbodyName: atPoint.waterbodyName,
    waterbodyType: atPoint.waterbodyType,
    waterbodyClass: atPoint.waterbodyClass,
    assessmentStatus: atPoint.assessmentStatus,
    assessmentCycle: atPoint.assessmentCycle,
    planningGroup: atPoint.planningGroup,
    parameters: atPoint.parameters,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    source: "FDEP Impaired Waters",
    retrievedAt: new Date().toISOString(),
  };
}
