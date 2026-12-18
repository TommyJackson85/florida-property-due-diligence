import { appUserAgent } from "@/lib/http/user-agent";

const BMAP_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/STATEWIDE_BMAP/MapServer";

const BMAP_LAYER_ID = 0;
const SPRINGS_PFA_LAYER_ID = 1;
const ARP_LAYER_ID = 2;

const DEFAULT_TIMEOUT_MS = 30_000;
const SEARCH_RADIUS_MILES = 5;
const MAX_NEARBY = 5;
/** Degrees of simplification for distance ranking (~100m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.001;

const BMAP_OUT_FIELDS = [
  "GROUP_NAME",
  "STATUS",
  "TYPE",
  "PARAMETERS",
  "DOC_NAME",
  "BMAP",
  "BMAPID",
  "DISTRICT",
  "ACRES",
].join(",");

const SPRINGS_OUT_FIELDS = ["NAME", "PROTECTION", "STATUS", "ACRES"].join(",");

const ARP_OUT_FIELDS = [
  "PLAN_NAME",
  "WATERBODY",
  "WBID",
  "PLAN_TYPE",
  "PARAMETER",
  "GROUP_NAME",
  "DISTRICT",
  "ADOPTED_YE",
  "CLASS",
  "WATER_TYPE",
].join(",");

export class BmapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BmapError";
  }
}

export type NearbyBmapArea = {
  name: string;
  status: string | null;
  type: string | null;
  parameters: string | null;
  district: string | null;
  documentName: string | null;
  distanceMiles: number;
};

export type NearbySpringsPfa = {
  name: string;
  protection: string | null;
  status: string | null;
  distanceMiles: number;
};

export type NearbyAlternativeRestorationPlan = {
  name: string;
  waterbody: string | null;
  wbid: string | null;
  planType: string | null;
  parameter: string | null;
  groupName: string | null;
  adoptedYear: string | null;
  distanceMiles: number;
};

export type BmapResult = {
  searchRadiusMiles: number;
  inBmap: boolean;
  bmapName: string | null;
  bmapStatus: string | null;
  bmapType: string | null;
  bmapParameters: string | null;
  bmapDocumentName: string | null;
  bmapDistrict: string | null;
  nearbyBmapCount: number;
  nearestBmaps: NearbyBmapArea[];
  inSpringsPriorityFocusArea: boolean;
  springsPfaName: string | null;
  springsPfaProtection: string | null;
  springsPfaStatus: string | null;
  nearbySpringsPfaCount: number;
  nearestSpringsPfas: NearbySpringsPfa[];
  inAlternativeRestorationPlan: boolean;
  alternativePlanName: string | null;
  alternativeWaterbody: string | null;
  alternativeWbid: string | null;
  alternativePlanType: string | null;
  alternativeParameter: string | null;
  nearbyAlternativePlanCount: number;
  nearestAlternativePlans: NearbyAlternativeRestorationPlan[];
  source: "FDEP Statewide BMAP";
  retrievedAt: string;
};

type BmapFeature = {
  attributes?: {
    GROUP_NAME?: string | null;
    STATUS?: string | null;
    TYPE?: string | null;
    PARAMETERS?: string | null;
    DOC_NAME?: string | null;
    BMAP?: string | null;
    BMAPID?: string | null;
    DISTRICT?: string | null;
    ACRES?: number | null;
  };
  geometry?: { rings?: number[][][] };
};

type SpringsFeature = {
  attributes?: {
    NAME?: string | null;
    PROTECTION?: string | null;
    STATUS?: string | null;
    ACRES?: number | null;
  };
  geometry?: { rings?: number[][][] };
};

type ArpFeature = {
  attributes?: {
    PLAN_NAME?: string | null;
    WATERBODY?: string | null;
    WBID?: string | null;
    PLAN_TYPE?: string | null;
    PARAMETER?: string | null;
    GROUP_NAME?: string | null;
    DISTRICT?: string | null;
    ADOPTED_YE?: string | null;
    CLASS?: string | null;
    WATER_TYPE?: string | null;
  };
  geometry?: { rings?: number[][][] };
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
      throw new BmapError(
        "The BMAP / restoration plan lookup timed out. Please try again in a moment.",
      );
    }
    throw new BmapError(
      "We couldn't reach the FDEP statewide BMAP service. Please try again later.",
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
    throw new BmapError(
      "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new BmapError(
      "The FDEP statewide BMAP service returned an unexpected response.",
    );
  }
}

function scoredDistance(
  lat: number,
  lon: number,
  rings: number[][][] | undefined,
): number | null {
  const distanceMiles = distanceToRingsMiles(lat, lon, rings);
  if (distanceMiles == null) return SEARCH_RADIUS_MILES;
  const distance = Math.max(0, Math.round(distanceMiles * 1000) / 1000);
  if (distance > SEARCH_RADIUS_MILES + 0.05) return null;
  return Math.min(distance, SEARCH_RADIUS_MILES);
}

async function lookupBmapAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inBmap: boolean;
  bmapName: string | null;
  bmapStatus: string | null;
  bmapType: string | null;
  bmapParameters: string | null;
  bmapDocumentName: string | null;
  bmapDistrict: string | null;
}> {
  const url = new URL(`${BMAP_MAP_SERVER}/${BMAP_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", BMAP_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new BmapError(
      data.error.message ??
        "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as BmapFeature | null;
  if (!feature) {
    return {
      inBmap: false,
      bmapName: null,
      bmapStatus: null,
      bmapType: null,
      bmapParameters: null,
      bmapDocumentName: null,
      bmapDistrict: null,
    };
  }

  return {
    inBmap: true,
    bmapName:
      clean(feature.attributes?.BMAP) ?? clean(feature.attributes?.GROUP_NAME),
    bmapStatus: clean(feature.attributes?.STATUS),
    bmapType: clean(feature.attributes?.TYPE),
    bmapParameters: clean(feature.attributes?.PARAMETERS),
    bmapDocumentName: clean(feature.attributes?.DOC_NAME),
    bmapDistrict: clean(feature.attributes?.DISTRICT),
  };
}

async function lookupNearbyBmaps(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyBmapCount: number; nearestBmaps: NearbyBmapArea[] }> {
  const url = new URL(`${BMAP_MAP_SERVER}/${BMAP_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", BMAP_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new BmapError(
      data.error.message ??
        "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  const scored: NearbyBmapArea[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as BmapFeature[]) {
    const name =
      clean(feature.attributes?.BMAP) ?? clean(feature.attributes?.GROUP_NAME);
    if (!name) continue;

    const distance = scoredDistance(lat, lon, feature.geometry?.rings);
    if (distance == null) continue;

    const key = `${name}|${clean(feature.attributes?.BMAPID) ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      status: clean(feature.attributes?.STATUS),
      type: clean(feature.attributes?.TYPE),
      parameters: clean(feature.attributes?.PARAMETERS),
      district: clean(feature.attributes?.DISTRICT),
      documentName: clean(feature.attributes?.DOC_NAME),
      distanceMiles: distance,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyBmapCount: scored.length,
    nearestBmaps: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupSpringsAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inSpringsPriorityFocusArea: boolean;
  springsPfaName: string | null;
  springsPfaProtection: string | null;
  springsPfaStatus: string | null;
}> {
  const url = new URL(`${BMAP_MAP_SERVER}/${SPRINGS_PFA_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", SPRINGS_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new BmapError(
      data.error.message ??
        "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as SpringsFeature | null;
  if (!feature) {
    return {
      inSpringsPriorityFocusArea: false,
      springsPfaName: null,
      springsPfaProtection: null,
      springsPfaStatus: null,
    };
  }

  return {
    inSpringsPriorityFocusArea: true,
    springsPfaName: clean(feature.attributes?.NAME),
    springsPfaProtection: clean(feature.attributes?.PROTECTION),
    springsPfaStatus: clean(feature.attributes?.STATUS),
  };
}

async function lookupNearbySpringsPfas(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbySpringsPfaCount: number;
  nearestSpringsPfas: NearbySpringsPfa[];
}> {
  const url = new URL(`${BMAP_MAP_SERVER}/${SPRINGS_PFA_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", SPRINGS_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new BmapError(
      data.error.message ??
        "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  const scored: NearbySpringsPfa[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as SpringsFeature[]) {
    const name = clean(feature.attributes?.NAME);
    if (!name) continue;

    const distance = scoredDistance(lat, lon, feature.geometry?.rings);
    if (distance == null) continue;
    if (seen.has(name)) continue;
    seen.add(name);

    scored.push({
      name,
      protection: clean(feature.attributes?.PROTECTION),
      status: clean(feature.attributes?.STATUS),
      distanceMiles: distance,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbySpringsPfaCount: scored.length,
    nearestSpringsPfas: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupArpAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inAlternativeRestorationPlan: boolean;
  alternativePlanName: string | null;
  alternativeWaterbody: string | null;
  alternativeWbid: string | null;
  alternativePlanType: string | null;
  alternativeParameter: string | null;
}> {
  const url = new URL(`${BMAP_MAP_SERVER}/${ARP_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", ARP_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new BmapError(
      data.error.message ??
        "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as ArpFeature | null;
  if (!feature) {
    return {
      inAlternativeRestorationPlan: false,
      alternativePlanName: null,
      alternativeWaterbody: null,
      alternativeWbid: null,
      alternativePlanType: null,
      alternativeParameter: null,
    };
  }

  return {
    inAlternativeRestorationPlan: true,
    alternativePlanName: clean(feature.attributes?.PLAN_NAME),
    alternativeWaterbody: clean(feature.attributes?.WATERBODY),
    alternativeWbid: clean(feature.attributes?.WBID),
    alternativePlanType: clean(feature.attributes?.PLAN_TYPE),
    alternativeParameter: clean(feature.attributes?.PARAMETER),
  };
}

async function lookupNearbyArps(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyAlternativePlanCount: number;
  nearestAlternativePlans: NearbyAlternativeRestorationPlan[];
}> {
  const url = new URL(`${BMAP_MAP_SERVER}/${ARP_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", ARP_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new BmapError(
      data.error.message ??
        "The FDEP statewide BMAP service returned an error. Please try again later.",
    );
  }

  const scored: NearbyAlternativeRestorationPlan[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as ArpFeature[]) {
    const name = clean(feature.attributes?.PLAN_NAME);
    if (!name) continue;

    const distance = scoredDistance(lat, lon, feature.geometry?.rings);
    if (distance == null) continue;

    const wbid = clean(feature.attributes?.WBID);
    const key = `${name}|${wbid ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      waterbody: clean(feature.attributes?.WATERBODY),
      wbid,
      planType: clean(feature.attributes?.PLAN_TYPE),
      parameter: clean(feature.attributes?.PARAMETER),
      groupName: clean(feature.attributes?.GROUP_NAME),
      adoptedYear: clean(feature.attributes?.ADOPTED_YE),
      distanceMiles: distance,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyAlternativePlanCount: scored.length,
    nearestAlternativePlans: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP Basin Management Action Plans, springs priority focus areas,
 * and alternative restoration plans at a point and within 5 miles.
 */
export async function lookupBmap(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<BmapResult> {
  const [bmapAt, nearbyBmaps, springsAt, nearbySprings, arpAt, nearbyArps] =
    await Promise.all([
      lookupBmapAtPoint(lat, lon, timeoutMs),
      lookupNearbyBmaps(lat, lon, timeoutMs),
      lookupSpringsAtPoint(lat, lon, timeoutMs),
      lookupNearbySpringsPfas(lat, lon, timeoutMs),
      lookupArpAtPoint(lat, lon, timeoutMs),
      lookupNearbyArps(lat, lon, timeoutMs),
    ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    ...bmapAt,
    nearbyBmapCount: nearbyBmaps.nearbyBmapCount,
    nearestBmaps: nearbyBmaps.nearestBmaps,
    ...springsAt,
    nearbySpringsPfaCount: nearbySprings.nearbySpringsPfaCount,
    nearestSpringsPfas: nearbySprings.nearestSpringsPfas,
    ...arpAt,
    nearbyAlternativePlanCount: nearbyArps.nearbyAlternativePlanCount,
    nearestAlternativePlans: nearbyArps.nearestAlternativePlans,
    source: "FDEP Statewide BMAP",
    retrievedAt: new Date().toISOString(),
  };
}
