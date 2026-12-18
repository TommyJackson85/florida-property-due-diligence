import { appUserAgent } from "@/lib/http/user-agent";

const NNC_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/NNC/MapServer";

const COASTAL_LAYER_ID = 1;
const ESTUARY_LAYER_ID = 3;
const STREAM_LAYER_ID = 5;

const DEFAULT_TIMEOUT_MS = 25_000;
const SEARCH_RADIUS_MILES = 5;
const MAX_NEARBY = 5;
/** Degrees of simplification for distance ranking (~100m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.001;

const STREAM_OUT_FIELDS = [
  "NUTRIENT_WATERSHED_REGION",
  "WATERBODY_TYPE",
  "RULE_CITATION",
  "RULE_CITATION_URL",
  "CHL_A_CRITERION",
  "TN_TXT",
  "TP_TXT",
  "TN_EXPRESSION",
  "TP_EXPRESSION",
].join(",");

const ESTUARY_OUT_FIELDS = [
  "ESTUARY",
  "SEGMENT_NAME",
  "ESTUARY_SEGMENT_CODE",
  "WATERBODY_TYPE",
  "RULE_CITATION",
  "RULE_CITATION_URL",
  "CHLA_TEXT",
  "TN_TEXT",
  "TP_TEXT",
].join(",");

const COASTAL_OUT_FIELDS = [
  "NUTRIENT_REGION",
  "SEGMENT_CODE",
  "SEGMENT_NAME",
  "WATERBODY_TYPE",
  "RULE_CITATION",
  "RULE_CITATION_URL",
  "CHLA_TEXT",
  "TN_CRITERION",
  "TP_CRITERION",
].join(",");

export class NncError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NncError";
  }
}

export type NearbyEstuaryNnc = {
  estuary: string;
  segmentName: string | null;
  segmentCode: string | null;
  chlaText: string | null;
  tnText: string | null;
  tpText: string | null;
  ruleCitation: string | null;
  ruleUrl: string | null;
  distanceMiles: number;
};

export type NearbyCoastalNnc = {
  region: string;
  segmentCode: string | null;
  segmentName: string | null;
  chlaText: string | null;
  tnCriterion: string | null;
  tpCriterion: string | null;
  ruleCitation: string | null;
  ruleUrl: string | null;
  distanceMiles: number;
};

export type NncResult = {
  searchRadiusMiles: number;
  inStreamNutrientRegion: boolean;
  streamRegion: string | null;
  streamRuleCitation: string | null;
  streamRuleUrl: string | null;
  streamChlaText: string | null;
  streamTnText: string | null;
  streamTpText: string | null;
  nearbyEstuaryCount: number;
  nearestEstuaries: NearbyEstuaryNnc[];
  nearbyCoastalCount: number;
  nearestCoastal: NearbyCoastalNnc[];
  source: "FDEP Numeric Nutrient Criteria (NNC)";
  retrievedAt: string;
};

type StreamFeature = {
  attributes?: {
    NUTRIENT_WATERSHED_REGION?: string | null;
    WATERBODY_TYPE?: string | null;
    RULE_CITATION?: string | null;
    RULE_CITATION_URL?: string | null;
    CHL_A_CRITERION?: string | null;
    TN_TXT?: string | null;
    TP_TXT?: string | null;
    TN_EXPRESSION?: string | null;
    TP_EXPRESSION?: string | null;
  };
};

type EstuaryFeature = {
  attributes?: {
    ESTUARY?: string | null;
    SEGMENT_NAME?: string | null;
    ESTUARY_SEGMENT_CODE?: string | null;
    WATERBODY_TYPE?: string | null;
    RULE_CITATION?: string | null;
    RULE_CITATION_URL?: string | null;
    CHLA_TEXT?: string | null;
    TN_TEXT?: string | null;
    TP_TEXT?: string | null;
  };
  geometry?: { rings?: number[][][] };
};

type CoastalFeature = {
  attributes?: {
    NUTRIENT_REGION?: string | null;
    SEGMENT_CODE?: string | null;
    SEGMENT_NAME?: string | null;
    WATERBODY_TYPE?: string | null;
    RULE_CITATION?: string | null;
    RULE_CITATION_URL?: string | null;
    CHLA_TEXT?: string | null;
    TN_CRITERION?: string | null;
    TP_CRITERION?: string | null;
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
      throw new NncError(
        "The numeric nutrient criteria lookup timed out. Please try again in a moment.",
      );
    }
    throw new NncError(
      "We couldn't reach the FDEP numeric nutrient criteria service. Please try again later.",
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new NncError(
      "The FDEP numeric nutrient criteria service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new NncError(
      "The FDEP numeric nutrient criteria service returned an unexpected response.",
    );
  }
}

async function lookupStreamAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inStreamNutrientRegion: boolean;
  streamRegion: string | null;
  streamRuleCitation: string | null;
  streamRuleUrl: string | null;
  streamChlaText: string | null;
  streamTnText: string | null;
  streamTpText: string | null;
}> {
  const url = new URL(`${NNC_MAP_SERVER}/${STREAM_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", STREAM_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new NncError(
      data.error.message ??
        "The FDEP numeric nutrient criteria service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as StreamFeature | null;
  if (!feature) {
    return {
      inStreamNutrientRegion: false,
      streamRegion: null,
      streamRuleCitation: null,
      streamRuleUrl: null,
      streamChlaText: null,
      streamTnText: null,
      streamTpText: null,
    };
  }

  return {
    inStreamNutrientRegion: true,
    streamRegion: clean(feature.attributes?.NUTRIENT_WATERSHED_REGION),
    streamRuleCitation: clean(feature.attributes?.RULE_CITATION),
    streamRuleUrl: clean(feature.attributes?.RULE_CITATION_URL),
    streamChlaText: clean(feature.attributes?.CHL_A_CRITERION),
    streamTnText:
      clean(feature.attributes?.TN_TXT) ??
      clean(feature.attributes?.TN_EXPRESSION),
    streamTpText:
      clean(feature.attributes?.TP_TXT) ??
      clean(feature.attributes?.TP_EXPRESSION),
  };
}

async function lookupNearbyEstuaries(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyEstuaryCount: number;
  nearestEstuaries: NearbyEstuaryNnc[];
}> {
  const url = new URL(`${NNC_MAP_SERVER}/${ESTUARY_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", ESTUARY_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new NncError(
      data.error.message ??
        "The FDEP numeric nutrient criteria service returned an error. Please try again later.",
    );
  }

  const scored: NearbyEstuaryNnc[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as EstuaryFeature[]) {
    const estuary = clean(feature.attributes?.ESTUARY);
    if (!estuary) continue;

    const distance = scoredDistance(lat, lon, feature.geometry?.rings);
    if (distance == null) continue;

    const segmentCode = clean(feature.attributes?.ESTUARY_SEGMENT_CODE);
    const key = `${estuary}|${segmentCode ?? clean(feature.attributes?.SEGMENT_NAME) ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      estuary,
      segmentName: clean(feature.attributes?.SEGMENT_NAME),
      segmentCode,
      chlaText: clean(feature.attributes?.CHLA_TEXT),
      tnText: clean(feature.attributes?.TN_TEXT),
      tpText: clean(feature.attributes?.TP_TEXT),
      ruleCitation: clean(feature.attributes?.RULE_CITATION),
      ruleUrl: clean(feature.attributes?.RULE_CITATION_URL),
      distanceMiles: distance,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyEstuaryCount: scored.length,
    nearestEstuaries: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupNearbyCoastal(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyCoastalCount: number;
  nearestCoastal: NearbyCoastalNnc[];
}> {
  const url = new URL(`${NNC_MAP_SERVER}/${COASTAL_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", COASTAL_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new NncError(
      data.error.message ??
        "The FDEP numeric nutrient criteria service returned an error. Please try again later.",
    );
  }

  const scored: NearbyCoastalNnc[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as CoastalFeature[]) {
    const region = clean(feature.attributes?.NUTRIENT_REGION);
    if (!region) continue;

    const distance = scoredDistance(lat, lon, feature.geometry?.rings);
    if (distance == null) continue;

    const segmentCode = clean(feature.attributes?.SEGMENT_CODE);
    const key = `${region}|${segmentCode ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      region,
      segmentCode,
      segmentName: clean(feature.attributes?.SEGMENT_NAME),
      chlaText: clean(feature.attributes?.CHLA_TEXT),
      tnCriterion: clean(feature.attributes?.TN_CRITERION),
      tpCriterion: clean(feature.attributes?.TP_CRITERION),
      ruleCitation: clean(feature.attributes?.RULE_CITATION),
      ruleUrl: clean(feature.attributes?.RULE_CITATION_URL),
      distanceMiles: distance,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCoastalCount: scored.length,
    nearestCoastal: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP Numeric Nutrient Criteria stream region at a point, plus nearby
 * estuary and coastal NNC segments within 5 miles.
 */
export async function lookupNnc(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<NncResult> {
  const [stream, estuaries, coastal] = await Promise.all([
    lookupStreamAtPoint(lat, lon, timeoutMs),
    lookupNearbyEstuaries(lat, lon, timeoutMs),
    lookupNearbyCoastal(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    ...stream,
    nearbyEstuaryCount: estuaries.nearbyEstuaryCount,
    nearestEstuaries: estuaries.nearestEstuaries,
    nearbyCoastalCount: coastal.nearbyCoastalCount,
    nearestCoastal: coastal.nearestCoastal,
    source: "FDEP Numeric Nutrient Criteria (NNC)",
    retrievedAt: new Date().toISOString(),
  };
}
