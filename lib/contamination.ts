import { appUserAgent } from "@/lib/http/user-agent";

const CLEANUP_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/CLEANUP_SP/MapServer";
const BROWNFIELD_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/BROWNFIELD_AREAS/MapServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 0.5;
/** Degrees ≈ 0.5 mile at Florida latitudes (slightly padded). */
const SEARCH_DELTA_DEG = 0.01;
const MAX_NEARBY = 5;

const CLEANUP_LAYER_NAME = "DEP Cleanup Sites";
const BROWNFIELD_SITE_LAYER_NAME = "Brownfield Sites";

const CLEANUP_OUT_FIELDS = [
  "BUSINESS_NAME",
  "ADDRESS1",
  "CITY",
  "RSC2_REMEDIATION_STATUS_KEY",
  "SOURCE_DATABASE_NAME",
  "CPAC_PROGRAM_AREA_ID",
  "CLCC_CLEANUP_CATEGORY_KEY",
].join(",");

const BROWNFIELD_OUT_FIELDS = [
  "SITE_NAME",
  "AREA_NAME",
  "CITY",
  "COUNTY",
  "SITE_ID",
].join(",");

const STATUS_LABELS: Record<string, string> = {
  OPEN: "Open",
  CLOSED: "Closed",
  NFA: "No further action",
  SRCO: "Site rehabilitation completion order",
};

const PROGRAM_LABELS: Record<string, string> = {
  CU: "Cleanup",
  BF: "Brownfields",
  PET: "Petroleum",
  DC: "Drycleaning",
  HW: "Hazardous waste",
  SF: "Superfund / CERCLA",
};

const CATEGORY_LABELS: Record<string, string> = {
  OTHCU: "Other cleanup",
  PETRO: "Petroleum",
  DRYC: "Drycleaning",
  BROWN: "Brownfield",
  CERCLA: "CERCLA / Superfund",
  HWCU: "Hazardous waste cleanup",
};

export class ContaminationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContaminationError";
  }
}

export type NearbyCleanupSite = {
  name: string;
  address: string | null;
  city: string | null;
  status: string | null;
  program: string | null;
  category: string | null;
  distanceMiles: number;
};

export type ContaminationResult = {
  searchRadiusMiles: number;
  nearbyCount: number;
  nearest: NearbyCleanupSite[];
  inBrownfieldSite: boolean;
  brownfieldSiteName: string | null;
  brownfieldAreaName: string | null;
  source: "FDEP Open Data Cleanup / Brownfields";
  retrievedAt: string;
};

type CleanupFeature = {
  attributes?: {
    BUSINESS_NAME?: string | null;
    ADDRESS1?: string | null;
    CITY?: string | null;
    RSC2_REMEDIATION_STATUS_KEY?: string | null;
    SOURCE_DATABASE_NAME?: string | null;
    CPAC_PROGRAM_AREA_ID?: string | null;
    CLCC_CLEANUP_CATEGORY_KEY?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

type BrownfieldFeature = {
  attributes?: {
    SITE_NAME?: string | null;
    AREA_NAME?: string | null;
    CITY?: string | null;
    COUNTY?: string | null;
    SITE_ID?: string | null;
  };
};

const cachedLayerIds: {
  cleanup?: number;
  brownfieldSite?: number;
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
      throw new ContaminationError(
        "The contamination lookup timed out. Please try again in a moment.",
      );
    }
    throw new ContaminationError(
      "We couldn't reach the FDEP contamination data service. Please try again later.",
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
  return map[cleaned.toUpperCase()] ?? cleaned;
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
  cacheKey: "cleanup" | "brownfieldSite",
  timeoutMs: number,
): Promise<number> {
  const cached = cachedLayerIds[cacheKey];
  if (cached != null) return cached;

  const response = await fetchWithTimeout(`${mapServer}?f=json`, timeoutMs);
  if (!response.ok) {
    throw new ContaminationError(
      "The FDEP contamination data service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new ContaminationError(
      "The FDEP contamination data service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) => item.name.trim().toLowerCase() === layerName.toLowerCase(),
  );
  if (!layer) {
    throw new ContaminationError(
      `Could not find the "${layerName}" layer in the FDEP service directory.`,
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
    throw new ContaminationError(
      "The FDEP contamination data service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ContaminationError(
      "The FDEP contamination data service returned an unexpected response.",
    );
  }
}

async function lookupNearbyCleanupSites(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyCleanupSite[] }> {
  const layerId = await findLayerId(
    CLEANUP_MAP_SERVER,
    CLEANUP_LAYER_NAME,
    "cleanup",
    timeoutMs,
  );

  const geometry = JSON.stringify({
    xmin: lon - SEARCH_DELTA_DEG,
    ymin: lat - SEARCH_DELTA_DEG,
    xmax: lon + SEARCH_DELTA_DEG,
    ymax: lat + SEARCH_DELTA_DEG,
    spatialReference: { wkid: 4326 },
  });

  const url = new URL(`${CLEANUP_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometryType", "esriGeometryEnvelope");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", CLEANUP_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ContaminationError(
      data.error.message ??
        "The FDEP contamination data service returned an error. Please try again later.",
    );
  }

  const scored: NearbyCleanupSite[] = [];
  for (const feature of (data.features ?? []) as CleanupFeature[]) {
    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = haversineMiles(lat, lon, y, x);
    if (distanceMiles > SEARCH_RADIUS_MILES) continue;

    const name = clean(feature.attributes?.BUSINESS_NAME);
    if (!name) continue;

    scored.push({
      name,
      address: clean(feature.attributes?.ADDRESS1),
      city: clean(feature.attributes?.CITY),
      status: labelCode(
        feature.attributes?.RSC2_REMEDIATION_STATUS_KEY,
        STATUS_LABELS,
      ),
      program: labelCode(feature.attributes?.CPAC_PROGRAM_AREA_ID, PROGRAM_LABELS),
      category: labelCode(
        feature.attributes?.CLCC_CLEANUP_CATEGORY_KEY,
        CATEGORY_LABELS,
      ),
      distanceMiles: Math.round(distanceMiles * 1000) / 1000,
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupBrownfieldSiteAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  matched: boolean;
  siteName: string | null;
  areaName: string | null;
}> {
  const layerId = await findLayerId(
    BROWNFIELD_MAP_SERVER,
    BROWNFIELD_SITE_LAYER_NAME,
    "brownfieldSite",
    timeoutMs,
  );

  const geometry = JSON.stringify({
    x: lon,
    y: lat,
    spatialReference: { wkid: 4326 },
  });

  const url = new URL(`${BROWNFIELD_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", BROWNFIELD_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    // Soft: brownfield intersect can fail while cleanup still works.
    return { matched: false, siteName: null, areaName: null };
  }

  const feature = (data.features?.[0] ?? null) as BrownfieldFeature | null;
  if (!feature) {
    return { matched: false, siteName: null, areaName: null };
  }

  return {
    matched: true,
    siteName: clean(feature.attributes?.SITE_NAME),
    areaName: clean(feature.attributes?.AREA_NAME),
  };
}

/**
 * Look up nearby FDEP cleanup sites and whether the point falls in a brownfield site.
 */
export async function lookupContamination(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ContaminationResult> {
  const [nearby, brownfield] = await Promise.all([
    lookupNearbyCleanupSites(lat, lon, timeoutMs),
    lookupBrownfieldSiteAtPoint(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    inBrownfieldSite: brownfield.matched,
    brownfieldSiteName: brownfield.siteName,
    brownfieldAreaName: brownfield.areaName,
    source: "FDEP Open Data Cleanup / Brownfields",
    retrievedAt: new Date().toISOString(),
  };
}
