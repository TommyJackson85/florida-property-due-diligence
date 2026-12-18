import { appUserAgent } from "@/lib/http/user-agent";

const OSI_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/OSI_DATA/MapServer";

const CLEAN_MARINA_LAYER_ID = 1;
const PUMPOUT_LAYER_ID = 2;

const DEFAULT_TIMEOUT_MS = 20_000;
const SEARCH_RADIUS_MILES = 1;
const MAX_NEARBY = 5;

const MARINA_OUT_FIELDS = [
  "FACILITY_NAME",
  "FACILITY_TYPE",
  "ADDRESS",
  "CITY",
  "ZIP",
  "COUNTY",
  "WEBSITE",
  "WATERBODY",
  "WET_SLIPS",
  "DRY_STORAGE",
  "PUMPOUT",
  "PUMPOUT_TYPE",
  "CMP_ID",
].join(",");

const PUMPOUT_OUT_FIELDS = [
  "FACILITY_NAME",
  "ADDRESS",
  "CITY",
  "ZIP",
  "COUNTY",
  "TYPE_OF_PROJECT",
  "WATERBODY",
  "COASTAL_INLAND",
  "CLEAN_VESSEL",
  "CLEAN_MARINA",
].join(",");

export class CleanMarinaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CleanMarinaError";
  }
}

export type NearbyCleanMarina = {
  name: string;
  facilityType: string | null;
  address: string | null;
  city: string | null;
  zip: string | null;
  county: string | null;
  waterbody: string | null;
  website: string | null;
  wetSlips: number | null;
  dryStorage: number | null;
  pumpout: string | null;
  pumpoutType: string | null;
  cmpId: string | null;
  distanceMiles: number;
};

export type NearbyPumpout = {
  name: string | null;
  address: string | null;
  city: string | null;
  zip: string | null;
  projectType: string | null;
  waterbody: string | null;
  coastalInland: string | null;
  cleanVesselId: string | null;
  distanceMiles: number;
};

export type CleanMarinaResult = {
  searchRadiusMiles: number;
  nearbyMarinaCount: number;
  nearestMarinas: NearbyCleanMarina[];
  nearbyPumpoutCount: number;
  nearestPumpouts: NearbyPumpout[];
  source: "FDEP Clean Marinas / Clean Vessel Act";
  retrievedAt: string;
};

type MarinaFeature = {
  attributes?: {
    FACILITY_NAME?: string | null;
    FACILITY_TYPE?: string | null;
    ADDRESS?: string | null;
    CITY?: string | null;
    ZIP?: string | number | null;
    COUNTY?: string | null;
    WEBSITE?: string | null;
    WATERBODY?: string | null;
    WET_SLIPS?: number | null;
    DRY_STORAGE?: number | null;
    PUMPOUT?: string | null;
    PUMPOUT_TYPE?: string | null;
    CMP_ID?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

type PumpoutFeature = {
  attributes?: {
    FACILITY_NAME?: string | null;
    ADDRESS?: string | null;
    CITY?: string | null;
    ZIP?: string | number | null;
    COUNTY?: string | null;
    TYPE_OF_PROJECT?: string | null;
    WATERBODY?: string | null;
    COASTAL_INLAND?: string | null;
    CLEAN_VESSEL?: string | null;
    CLEAN_MARINA?: string | null;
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
      throw new CleanMarinaError(
        "The Clean Marina lookup timed out. Please try again in a moment.",
      );
    }
    throw new CleanMarinaError(
      "We couldn't reach the FDEP Clean Marina / Clean Vessel Act service. Please try again later.",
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

function asNumber(value: number | null | undefined): number | null {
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new CleanMarinaError(
      "The FDEP Clean Marina / Clean Vessel Act service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new CleanMarinaError(
      "The FDEP Clean Marina / Clean Vessel Act service returned an unexpected response.",
    );
  }
}

async function lookupNearbyMarinas(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyMarinaCount: number;
  nearestMarinas: NearbyCleanMarina[];
}> {
  const url = new URL(`${OSI_MAP_SERVER}/${CLEAN_MARINA_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", MARINA_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new CleanMarinaError(
      data.error.message ??
        "The FDEP Clean Marina / Clean Vessel Act service returned an error. Please try again later.",
    );
  }

  const scored: NearbyCleanMarina[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as MarinaFeature[]) {
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!name) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > SEARCH_RADIUS_MILES + 0.05) continue;

    const cmpId = clean(feature.attributes?.CMP_ID);
    const key = cmpId ?? `${name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      facilityType: clean(feature.attributes?.FACILITY_TYPE),
      address: clean(feature.attributes?.ADDRESS),
      city: clean(feature.attributes?.CITY),
      zip: clean(feature.attributes?.ZIP),
      county: clean(feature.attributes?.COUNTY),
      waterbody: clean(feature.attributes?.WATERBODY),
      website: clean(feature.attributes?.WEBSITE),
      wetSlips: asNumber(feature.attributes?.WET_SLIPS),
      dryStorage: asNumber(feature.attributes?.DRY_STORAGE),
      pumpout: clean(feature.attributes?.PUMPOUT),
      pumpoutType: clean(feature.attributes?.PUMPOUT_TYPE),
      cmpId,
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyMarinaCount: scored.length,
    nearestMarinas: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupNearbyPumpouts(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyPumpoutCount: number;
  nearestPumpouts: NearbyPumpout[];
}> {
  const url = new URL(`${OSI_MAP_SERVER}/${PUMPOUT_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", PUMPOUT_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new CleanMarinaError(
      data.error.message ??
        "The FDEP Clean Marina / Clean Vessel Act service returned an error. Please try again later.",
    );
  }

  const scored: NearbyPumpout[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as PumpoutFeature[]) {
    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > SEARCH_RADIUS_MILES + 0.05) continue;

    const cleanVesselId = clean(feature.attributes?.CLEAN_VESSEL);
    const address = clean(feature.attributes?.ADDRESS);
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!cleanVesselId && !address && !name) continue;

    const key = cleanVesselId ?? `${address ?? name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      address,
      city: clean(feature.attributes?.CITY),
      zip: clean(feature.attributes?.ZIP),
      projectType: clean(feature.attributes?.TYPE_OF_PROJECT),
      waterbody: clean(feature.attributes?.WATERBODY),
      coastalInland: clean(feature.attributes?.COASTAL_INLAND),
      cleanVesselId,
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyPumpoutCount: scored.length,
    nearestPumpouts: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP Clean Marinas and Clean Vessel Act pumpout locations within 1 mile.
 */
export async function lookupCleanMarina(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<CleanMarinaResult> {
  const [marinas, pumpouts] = await Promise.all([
    lookupNearbyMarinas(lat, lon, timeoutMs),
    lookupNearbyPumpouts(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyMarinaCount: marinas.nearbyMarinaCount,
    nearestMarinas: marinas.nearestMarinas,
    nearbyPumpoutCount: pumpouts.nearbyPumpoutCount,
    nearestPumpouts: pumpouts.nearestPumpouts,
    source: "FDEP Clean Marinas / Clean Vessel Act",
    retrievedAt: new Date().toISOString(),
  };
}
