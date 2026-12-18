import { appUserAgent } from "@/lib/http/user-agent";

const SUBSIDENCE_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/FGS_SUBSIDENCE/MapServer";
const FGS_PUBLIC_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/FGS_PUBLIC/MapServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 2;
/** Degrees ≈ 2 miles at Florida latitudes (slightly padded). */
const SEARCH_DELTA_DEG = 0.04;
const MAX_NEARBY = 5;

const SUBSIDENCE_LAYER_NAME = "Subsidence Incident Reports";
const SINKHOLE_TYPES_LAYER_NAME = "Sinkhole Types";

const SUBSIDENCE_OUT_FIELDS = [
  "REF_NUM",
  "EVENT_DATE",
  "TRUE_SINK",
  "COUNTY",
  "OCITY",
  "SIZDIM",
  "SINLNGTH",
  "SINWIDTH",
  "SINDEPTH",
  "ACCURACY",
  "RPT_SOURCE",
  "LATDD",
  "LONGDD",
].join(",");

const SINKHOLE_TYPE_OUT_FIELDS = ["AREA_DESC", "DESC_1", "DESC_2"].join(",");

const TRUE_SINK_LABELS: Record<string, string> = {
  Y: "Yes",
  N: "No",
  U: "Unknown",
};

const COUNTY_LABELS: Record<string, string> = {
  ALACHUA: "Alachua",
  BAKER: "Baker",
  BAY: "Bay",
  BRADFORD: "Bradford",
  BREVARD: "Brevard",
  BROWARD: "Broward",
  CALHOUN: "Calhoun",
  CHARLOTTE: "Charlotte",
  CITRUS: "Citrus",
  CLAY: "Clay",
  COLLIER: "Collier",
  COLUMBIA: "Columbia",
  DESOTO: "DeSoto",
  DIXIE: "Dixie",
  DUVAL: "Duval",
  ESCAMBIA: "Escambia",
  FLAGLER: "Flagler",
  FRANKLIN: "Franklin",
  GADSDEN: "Gadsden",
  GILCHRIST: "Gilchrist",
  GLADES: "Glades",
  GULF: "Gulf",
  HAMILTON: "Hamilton",
  HARDEE: "Hardee",
  HENDRY: "Hendry",
  HERNANDO: "Hernando",
  HIGHLANDS: "Highlands",
  HILLSBOROUGH: "Hillsborough",
  HOLMES: "Holmes",
  INDIAN_RIVER: "Indian River",
  JACKSON: "Jackson",
  JEFFERSON: "Jefferson",
  LAFAYETTE: "Lafayette",
  LAKE: "Lake",
  LEE: "Lee",
  LEON: "Leon",
  LEVY: "Levy",
  LIBERTY: "Liberty",
  MADISON: "Madison",
  MANATEE: "Manatee",
  MARION: "Marion",
  MARTIN: "Martin",
  MIAMI_DADE: "Miami-Dade",
  MONROE: "Monroe",
  NASSAU: "Nassau",
  OKALOOSA: "Okaloosa",
  OKEECHOBEE: "Okeechobee",
  ORANGE: "Orange",
  OSCEOLA: "Osceola",
  PALM_BEACH: "Palm Beach",
  PASCO: "Pasco",
  PINELLAS: "Pinellas",
  POLK: "Polk",
  PUTNAM: "Putnam",
  SANTA_ROSA: "Santa Rosa",
  SARASOTA: "Sarasota",
  SEMINOLE: "Seminole",
  ST_JOHNS: "St. Johns",
  ST_LUCIE: "St. Lucie",
  SUMTER: "Sumter",
  SUWANNEE: "Suwannee",
  TAYLOR: "Taylor",
  UNION: "Union",
  VOLUSIA: "Volusia",
  WAKULLA: "Wakulla",
  WALTON: "Walton",
  WASHINGTON: "Washington",
};

export class SinkholeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SinkholeError";
  }
}

export type NearbySubsidenceIncident = {
  referenceNumber: string;
  eventDate: string | null;
  verifiedSinkhole: string | null;
  county: string | null;
  city: string | null;
  lengthFt: number | null;
  widthFt: number | null;
  depthFt: number | null;
  distanceMiles: number;
};

export type SinkholeResult = {
  searchRadiusMiles: number;
  nearbyCount: number;
  nearest: NearbySubsidenceIncident[];
  sinkholeTypeArea: string | null;
  sinkholeTypeSummary: string | null;
  sinkholeTypeDetail: string | null;
  source: "Florida Geological Survey (FDEP Open Data)";
  retrievedAt: string;
};

type SubsidenceFeature = {
  attributes?: {
    REF_NUM?: string | null;
    EVENT_DATE?: number | string | null;
    TRUE_SINK?: string | null;
    COUNTY?: string | null;
    OCITY?: string | null;
    SINLNGTH?: number | null;
    SINWIDTH?: number | null;
    SINDEPTH?: number | null;
    LATDD?: number | null;
    LONGDD?: number | null;
  };
  geometry?: { x?: number; y?: number };
};

type SinkholeTypeFeature = {
  attributes?: {
    AREA_DESC?: string | null;
    DESC_1?: string | null;
    DESC_2?: string | null;
  };
};

const cachedLayerIds: {
  subsidence?: number;
  sinkholeTypes?: number;
} = {};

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
      throw new SinkholeError(
        "The sinkhole / subsidence lookup timed out. Please try again in a moment.",
      );
    }
    throw new SinkholeError(
      "We couldn't reach the Florida Geological Survey data service. Please try again later.",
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

function labelCode(
  code: string | null | undefined,
  map: Record<string, string>,
): string | null {
  const cleaned = clean(code);
  if (!cleaned) return null;
  return map[cleaned.toUpperCase().replace(/[\s-]+/g, "_")] ?? cleaned;
}

function formatCounty(code: string | null | undefined): string | null {
  const cleaned = clean(code);
  if (!cleaned) return null;
  const key = cleaned.toUpperCase().replace(/[\s-]+/g, "_");
  return COUNTY_LABELS[key] ?? titleCase(cleaned);
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatEventDate(value: number | string | null | undefined): string | null {
  if (value == null || value === "") return null;
  const ms = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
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

async function findLayerId(
  mapServer: string,
  layerName: string,
  cacheKey: "subsidence" | "sinkholeTypes",
  timeoutMs: number,
): Promise<number> {
  const cached = cachedLayerIds[cacheKey];
  if (cached != null) return cached;

  const response = await fetchWithTimeout(`${mapServer}?f=json`, timeoutMs);
  if (!response.ok) {
    throw new SinkholeError(
      "The Florida Geological Survey data service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new SinkholeError(
      "The Florida Geological Survey data service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) => item.name.trim().toLowerCase() === layerName.toLowerCase(),
  );
  if (!layer) {
    throw new SinkholeError(
      `Could not find the "${layerName}" layer in the FGS service directory.`,
    );
  }

  cachedLayerIds[cacheKey] = layer.id;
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
    throw new SinkholeError(
      "The Florida Geological Survey data service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new SinkholeError(
      "The Florida Geological Survey data service returned an unexpected response.",
    );
  }
}

async function lookupNearbyIncidents(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbySubsidenceIncident[] }> {
  const layerId = await findLayerId(
    SUBSIDENCE_MAP_SERVER,
    SUBSIDENCE_LAYER_NAME,
    "subsidence",
    timeoutMs,
  );

  const geometry = JSON.stringify({
    xmin: lon - SEARCH_DELTA_DEG,
    ymin: lat - SEARCH_DELTA_DEG,
    xmax: lon + SEARCH_DELTA_DEG,
    ymax: lat + SEARCH_DELTA_DEG,
    spatialReference: { wkid: 4326 },
  });

  const url = new URL(`${SUBSIDENCE_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometryType", "esriGeometryEnvelope");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", SUBSIDENCE_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new SinkholeError(
      data.error.message ??
        "The Florida Geological Survey data service returned an error. Please try again later.",
    );
  }

  const scored: NearbySubsidenceIncident[] = [];
  for (const feature of (data.features ?? []) as SubsidenceFeature[]) {
    const attrs = feature.attributes;
    const geomX = feature.geometry?.x;
    const geomY = feature.geometry?.y;
    const attrLon = asFiniteNumber(attrs?.LONGDD);
    const attrLat = asFiniteNumber(attrs?.LATDD);

    const x = typeof geomX === "number" ? geomX : attrLon;
    const y = typeof geomY === "number" ? geomY : attrLat;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = haversineMiles(lat, lon, y, x);
    if (distanceMiles > SEARCH_RADIUS_MILES) continue;

    const referenceNumber = clean(attrs?.REF_NUM);
    if (!referenceNumber) continue;

    scored.push({
      referenceNumber,
      eventDate: formatEventDate(attrs?.EVENT_DATE),
      verifiedSinkhole: labelCode(attrs?.TRUE_SINK, TRUE_SINK_LABELS),
      county: formatCounty(attrs?.COUNTY),
      city: clean(attrs?.OCITY),
      lengthFt: asFiniteNumber(attrs?.SINLNGTH),
      widthFt: asFiniteNumber(attrs?.SINWIDTH),
      depthFt: asFiniteNumber(attrs?.SINDEPTH),
      distanceMiles: Math.round(distanceMiles * 1000) / 1000,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupSinkholeTypeAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  area: string | null;
  summary: string | null;
  detail: string | null;
}> {
  const layerId = await findLayerId(
    FGS_PUBLIC_MAP_SERVER,
    SINKHOLE_TYPES_LAYER_NAME,
    "sinkholeTypes",
    timeoutMs,
  );

  const geometry = JSON.stringify({
    x: lon,
    y: lat,
    spatialReference: { wkid: 4326 },
  });

  const url = new URL(`${FGS_PUBLIC_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", SINKHOLE_TYPE_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    return { area: null, summary: null, detail: null };
  }

  const feature = (data.features?.[0] ?? null) as SinkholeTypeFeature | null;
  return {
    area: clean(feature?.attributes?.AREA_DESC),
    summary: clean(feature?.attributes?.DESC_1),
    detail: clean(feature?.attributes?.DESC_2),
  };
}

/**
 * Look up nearby FGS subsidence incident reports and FGS sinkhole-type area.
 */
export async function lookupSinkhole(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<SinkholeResult> {
  const [nearby, sinkholeType] = await Promise.all([
    lookupNearbyIncidents(lat, lon, timeoutMs),
    lookupSinkholeTypeAtPoint(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    sinkholeTypeArea: sinkholeType.area,
    sinkholeTypeSummary: sinkholeType.summary,
    sinkholeTypeDetail: sinkholeType.detail,
    source: "Florida Geological Survey (FDEP Open Data)",
    retrievedAt: new Date().toISOString(),
  };
}
