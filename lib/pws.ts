import { appUserAgent } from "@/lib/http/user-agent";

const PWS_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/PWS/MapServer";

const PLANTS_LAYER_ID = 1;
const WELLS_LAYER_ID = 2;
const LSLI_LAYER_ID = 3;

const DEFAULT_TIMEOUT_MS = 20_000;
const SEARCH_RADIUS_MILES = 10;
const MAX_NEARBY = 5;

const PLANT_OUT_FIELDS = [
  "PWS_ID",
  "PWS_NAME",
  "PWS_CITY",
  "PWS_TYPE",
  "PWS_STATUS",
  "PWS_POP_SERVED",
  "PLANT_NAME",
  "PLANT_STATUS",
].join(",");

const WELL_OUT_FIELDS = [
  "PWS_ID",
  "PWS_NAME",
  "PWS_TYPE",
  "WELL_NAME",
  "WELL_STATUS",
  "AQUIFER",
  "WELL_DEPTH_DRILLED",
].join(",");

const LSLI_OUT_FIELDS = [
  "PWS_ID",
  "PWS_NAME",
  "SERVICE_CONNECTIONS_NUM",
  "LSL_NUM",
  "GRR_NUM",
  "UNKNOWN_NUM",
  "NONLEAD_NUM",
].join(",");

export class PwsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PwsError";
  }
}

export type NearbyPwsPlant = {
  name: string;
  plantName: string | null;
  pwsId: string | null;
  city: string | null;
  pwsType: string | null;
  status: string | null;
  populationServed: number | null;
  distanceMiles: number;
};

export type NearbyPwsWellSystem = {
  name: string;
  pwsId: string | null;
  pwsType: string | null;
  wellCount: number;
  nearestWellName: string | null;
  aquifer: string | null;
  distanceMiles: number;
};

export type NearbyPwsLsli = {
  name: string;
  pwsId: string | null;
  serviceConnections: number | null;
  leadCount: number | null;
  galvanizedRequiringReplacement: number | null;
  unknownCount: number | null;
  nonLeadCount: number | null;
  distanceMiles: number;
};

export type PwsResult = {
  searchRadiusMiles: number;
  nearbyPlantCount: number;
  nearestPlants: NearbyPwsPlant[];
  nearbyWellCount: number;
  nearbyWellSystemCount: number;
  nearestWellSystems: NearbyPwsWellSystem[];
  nearbyLsliCount: number;
  nearestLsli: NearbyPwsLsli[];
  source: "FDEP Public Water Supply (PWS)";
  retrievedAt: string;
};

type PlantFeature = {
  attributes?: {
    PWS_ID?: number | string | null;
    PWS_NAME?: string | null;
    PWS_CITY?: string | null;
    PWS_TYPE?: string | null;
    PWS_STATUS?: string | null;
    PWS_POP_SERVED?: number | null;
    PLANT_NAME?: string | null;
    PLANT_STATUS?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

type WellFeature = {
  attributes?: {
    PWS_ID?: number | string | null;
    PWS_NAME?: string | null;
    PWS_TYPE?: string | null;
    WELL_NAME?: string | null;
    WELL_STATUS?: string | null;
    AQUIFER?: string | null;
    WELL_DEPTH_DRILLED?: number | null;
  };
  geometry?: { x?: number; y?: number };
};

type LsliFeature = {
  attributes?: {
    PWS_ID?: string | number | null;
    PWS_NAME?: string | null;
    SERVICE_CONNECTIONS_NUM?: number | null;
    LSL_NUM?: number | null;
    GRR_NUM?: number | null;
    UNKNOWN_NUM?: number | null;
    NONLEAD_NUM?: number | null;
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
      throw new PwsError(
        "The public water supply lookup timed out. Please try again in a moment.",
      );
    }
    throw new PwsError(
      "We couldn't reach the FDEP public water supply (PWS) service. Please try again later.",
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
    throw new PwsError(
      "The FDEP public water supply (PWS) service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new PwsError(
      "The FDEP public water supply (PWS) service returned an unexpected response.",
    );
  }
}

function nearbyQueryUrl(
  layerId: number,
  lat: number,
  lon: number,
  outFields: string,
): string {
  const url = new URL(`${PWS_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", outFields);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("resultRecordCount", "2000");
  url.searchParams.set("f", "json");
  return url.toString();
}

async function lookupPlants(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyPlantCount: number; nearestPlants: NearbyPwsPlant[] }> {
  const data = await queryJson(
    nearbyQueryUrl(PLANTS_LAYER_ID, lat, lon, PLANT_OUT_FIELDS),
    timeoutMs,
  );
  if (data.error) {
    throw new PwsError(
      data.error.message ??
        "The FDEP public water supply (PWS) service returned an error. Please try again later.",
    );
  }

  const scored: NearbyPwsPlant[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as PlantFeature[]) {
    const name = clean(feature.attributes?.PWS_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (distanceMiles == null || distanceMiles > SEARCH_RADIUS_MILES + 0.05) {
      continue;
    }

    const pwsId = clean(feature.attributes?.PWS_ID);
    const plantName = clean(feature.attributes?.PLANT_NAME);
    const key = `${pwsId ?? ""}|${plantName ?? name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const pop = feature.attributes?.PWS_POP_SERVED;

    scored.push({
      name,
      plantName,
      pwsId,
      city: clean(feature.attributes?.PWS_CITY),
      pwsType: clean(feature.attributes?.PWS_TYPE),
      status:
        clean(feature.attributes?.PLANT_STATUS) ??
        clean(feature.attributes?.PWS_STATUS),
      populationServed:
        typeof pop === "number" && Number.isFinite(pop) ? pop : null,
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyPlantCount: scored.length,
    nearestPlants: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupWells(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyWellCount: number;
  nearbyWellSystemCount: number;
  nearestWellSystems: NearbyPwsWellSystem[];
}> {
  const data = await queryJson(
    nearbyQueryUrl(WELLS_LAYER_ID, lat, lon, WELL_OUT_FIELDS),
    timeoutMs,
  );
  if (data.error) {
    throw new PwsError(
      data.error.message ??
        "The FDEP public water supply (PWS) service returned an error. Please try again later.",
    );
  }

  const grouped = new Map<string, NearbyPwsWellSystem>();

  for (const feature of (data.features ?? []) as WellFeature[]) {
    const name = clean(feature.attributes?.PWS_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (distanceMiles == null || distanceMiles > SEARCH_RADIUS_MILES + 0.05) {
      continue;
    }

    const pwsId = clean(feature.attributes?.PWS_ID);
    const key = pwsId ?? name;
    const existing = grouped.get(key);
    const wellName = clean(feature.attributes?.WELL_NAME);
    const aquifer = clean(feature.attributes?.AQUIFER);
    const capped = Math.min(distanceMiles, SEARCH_RADIUS_MILES);

    if (existing) {
      existing.wellCount += 1;
      if (capped < existing.distanceMiles) {
        existing.distanceMiles = capped;
        existing.nearestWellName = wellName;
        existing.aquifer = aquifer;
      }
      continue;
    }

    grouped.set(key, {
      name,
      pwsId,
      pwsType: clean(feature.attributes?.PWS_TYPE),
      wellCount: 1,
      nearestWellName: wellName,
      aquifer,
      distanceMiles: capped,
    });
  }

  const scored = [...grouped.values()].sort(
    (a, b) => a.distanceMiles - b.distanceMiles,
  );
  return {
    nearbyWellCount: scored.reduce((sum, system) => sum + system.wellCount, 0),
    nearbyWellSystemCount: scored.length,
    nearestWellSystems: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupLsli(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyLsliCount: number; nearestLsli: NearbyPwsLsli[] }> {
  const data = await queryJson(
    nearbyQueryUrl(LSLI_LAYER_ID, lat, lon, LSLI_OUT_FIELDS),
    timeoutMs,
  );
  if (data.error) {
    throw new PwsError(
      data.error.message ??
        "The FDEP public water supply (PWS) service returned an error. Please try again later.",
    );
  }

  const grouped = new Map<string, NearbyPwsLsli>();

  for (const feature of (data.features ?? []) as LsliFeature[]) {
    const name = clean(feature.attributes?.PWS_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (distanceMiles == null || distanceMiles > SEARCH_RADIUS_MILES + 0.05) {
      continue;
    }

    const pwsId = clean(feature.attributes?.PWS_ID);
    const key = pwsId ?? name;
    const capped = Math.min(distanceMiles, SEARCH_RADIUS_MILES);
    const existing = grouped.get(key);
    if (existing) {
      existing.distanceMiles = Math.min(existing.distanceMiles, capped);
      continue;
    }

    grouped.set(key, {
      name,
      pwsId,
      serviceConnections: feature.attributes?.SERVICE_CONNECTIONS_NUM ?? null,
      leadCount: feature.attributes?.LSL_NUM ?? null,
      galvanizedRequiringReplacement: feature.attributes?.GRR_NUM ?? null,
      unknownCount: feature.attributes?.UNKNOWN_NUM ?? null,
      nonLeadCount: feature.attributes?.NONLEAD_NUM ?? null,
      distanceMiles: capped,
    });
  }

  const scored = [...grouped.values()].sort(
    (a, b) => a.distanceMiles - b.distanceMiles,
  );
  return {
    nearbyLsliCount: scored.length,
    nearestLsli: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up nearby FDEP public water supply plants, wells (grouped by system),
 * and lead service line inventories within 10 miles.
 */
export async function lookupPws(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<PwsResult> {
  const [plants, wells, lsli] = await Promise.all([
    lookupPlants(lat, lon, timeoutMs),
    lookupWells(lat, lon, timeoutMs),
    lookupLsli(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyPlantCount: plants.nearbyPlantCount,
    nearestPlants: plants.nearestPlants,
    nearbyWellCount: wells.nearbyWellCount,
    nearbyWellSystemCount: wells.nearbyWellSystemCount,
    nearestWellSystems: wells.nearestWellSystems,
    nearbyLsliCount: lsli.nearbyLsliCount,
    nearestLsli: lsli.nearestLsli,
    source: "FDEP Public Water Supply (PWS)",
    retrievedAt: new Date().toISOString(),
  };
}
