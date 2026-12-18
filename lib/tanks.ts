import { appUserAgent } from "@/lib/http/user-agent";

const STCM_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/DWM_STCM/MapServer";

const REGISTERED_TANKS_LAYER_ID = 1;
const PCTS_DISCHARGE_LAYER_ID = 2;

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 0.5;
const MAX_NEARBY = 5;

const TANK_OUT_FIELDS = [
  "FACILITY_NAME",
  "ADDRESS1",
  "CITY",
  "COUNTY",
  "FACILITY_STATUS",
  "FACILITY_TYPE",
  "FACILITY_CLEANUP_STATUS",
].join(",");

const DISCHARGE_OUT_FIELDS = [
  "FACILITY_NAME",
  "ADDRESS",
  "CITY",
  "FACILITY_STATUS",
  "GENERAL_CLEANUP_STATUS",
  "DISCHARGE_CLEANUP_STATUS",
  "ELIGIBILITY_PROGRAM",
].join(",");

export class TanksError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TanksError";
  }
}

export type NearbyTankFacility = {
  name: string;
  address: string | null;
  city: string | null;
  county: string | null;
  status: string | null;
  facilityType: string | null;
  cleanupStatus: string | null;
  distanceMiles: number;
};

export type NearbyTankDischarge = {
  name: string;
  address: string | null;
  city: string | null;
  facilityStatus: string | null;
  cleanupStatus: string | null;
  dischargeCleanupStatus: string | null;
  eligibilityProgram: string | null;
  distanceMiles: number;
};

export type TanksResult = {
  searchRadiusMiles: number;
  nearbyFacilityCount: number;
  nearestFacilities: NearbyTankFacility[];
  nearbyDischargeCount: number;
  nearestDischarges: NearbyTankDischarge[];
  source: "FDEP Storage Tank Contamination Monitoring (STCM)";
  retrievedAt: string;
};

type TankFeature = {
  attributes?: {
    FACILITY_NAME?: string | null;
    ADDRESS1?: string | null;
    CITY?: string | null;
    COUNTY?: string | null;
    FACILITY_STATUS?: string | null;
    FACILITY_TYPE?: string | null;
    FACILITY_CLEANUP_STATUS?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

type DischargeFeature = {
  attributes?: {
    FACILITY_NAME?: string | null;
    ADDRESS?: string | null;
    CITY?: string | null;
    FACILITY_STATUS?: string | null;
    GENERAL_CLEANUP_STATUS?: string | null;
    DISCHARGE_CLEANUP_STATUS?: string | null;
    ELIGIBILITY_PROGRAM?: string | null;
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
      throw new TanksError(
        "The storage tank lookup timed out. Please try again in a moment.",
      );
    }
    throw new TanksError(
      "We couldn't reach the FDEP storage tank (STCM) service. Please try again later.",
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

function distanceFromPointGeometry(
  lat: number,
  lon: number,
  geometry: { x?: number; y?: number } | undefined,
): number | null {
  const x = geometry?.x;
  const y = geometry?.y;
  if (typeof x !== "number" || typeof y !== "number") return null;
  return Math.max(0, Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000);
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
    throw new TanksError(
      "The FDEP storage tank (STCM) service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new TanksError(
      "The FDEP storage tank (STCM) service returned an unexpected response.",
    );
  }
}

function nearbyQueryUrl(
  layerId: number,
  lat: number,
  lon: number,
  outFields: string,
): string {
  const url = new URL(`${STCM_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", outFields);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");
  return url.toString();
}

async function lookupNearbyFacilities(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyFacilityCount: number; nearestFacilities: NearbyTankFacility[] }> {
  const data = await queryJson(
    nearbyQueryUrl(REGISTERED_TANKS_LAYER_ID, lat, lon, TANK_OUT_FIELDS),
    timeoutMs,
  );
  if (data.error) {
    throw new TanksError(
      data.error.message ??
        "The FDEP storage tank (STCM) service returned an error. Please try again later.",
    );
  }

  const scored: NearbyTankFacility[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as TankFeature[]) {
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (distanceMiles == null || distanceMiles > SEARCH_RADIUS_MILES + 0.05) {
      continue;
    }

    const address = clean(feature.attributes?.ADDRESS1);
    const key = `${name}|${address ?? ""}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      address,
      city: clean(feature.attributes?.CITY),
      county: clean(feature.attributes?.COUNTY),
      status: clean(feature.attributes?.FACILITY_STATUS),
      facilityType: clean(feature.attributes?.FACILITY_TYPE),
      cleanupStatus: clean(feature.attributes?.FACILITY_CLEANUP_STATUS),
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyFacilityCount: scored.length,
    nearestFacilities: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupNearbyDischarges(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyDischargeCount: number;
  nearestDischarges: NearbyTankDischarge[];
}> {
  const data = await queryJson(
    nearbyQueryUrl(PCTS_DISCHARGE_LAYER_ID, lat, lon, DISCHARGE_OUT_FIELDS),
    timeoutMs,
  );
  if (data.error) {
    throw new TanksError(
      data.error.message ??
        "The FDEP storage tank (STCM) service returned an error. Please try again later.",
    );
  }

  const scored: NearbyTankDischarge[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as DischargeFeature[]) {
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (distanceMiles == null || distanceMiles > SEARCH_RADIUS_MILES + 0.05) {
      continue;
    }

    const address = clean(feature.attributes?.ADDRESS);
    const key = `${name}|${address ?? ""}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      address,
      city: clean(feature.attributes?.CITY),
      facilityStatus: clean(feature.attributes?.FACILITY_STATUS),
      cleanupStatus: clean(feature.attributes?.GENERAL_CLEANUP_STATUS),
      dischargeCleanupStatus: clean(
        feature.attributes?.DISCHARGE_CLEANUP_STATUS,
      ),
      eligibilityProgram: clean(feature.attributes?.ELIGIBILITY_PROGRAM),
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyDischargeCount: scored.length,
    nearestDischarges: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up nearby FDEP registered storage-tank facilities and PCTS petroleum
 * discharges within 0.5 mile.
 */
export async function lookupTanks(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<TanksResult> {
  const [facilities, discharges] = await Promise.all([
    lookupNearbyFacilities(lat, lon, timeoutMs),
    lookupNearbyDischarges(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyFacilityCount: facilities.nearbyFacilityCount,
    nearestFacilities: facilities.nearestFacilities,
    nearbyDischargeCount: discharges.nearbyDischargeCount,
    nearestDischarges: discharges.nearestDischarges,
    source: "FDEP Storage Tank Contamination Monitoring (STCM)",
    retrievedAt: new Date().toISOString(),
  };
}
