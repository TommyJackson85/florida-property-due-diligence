import { appUserAgent } from "@/lib/http/user-agent";

const WAFR_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/WAFR/MapServer";

const NPDES_STORMWATER_LAYER_ID = 0;
const WASTEWATER_FACILITIES_LAYER_ID = 3;

const DEFAULT_TIMEOUT_MS = 15_000;
const STORMWATER_RADIUS_MILES = 0.5;
const WASTEWATER_RADIUS_MILES = 2;
const MAX_NEARBY = 5;

const FACILITY_OUT_FIELDS = [
  "FACILITY_ID",
  "FACILITY_NAME",
  "FACILITY_TYPE",
  "FACILITY_STATUS",
  "NPDES",
  "ENVIRONMENTAL_INTEREST",
  "COUNTY_NAME",
  "DESIGN_CAPACITY",
  "PERMITTED_CAPACITY",
].join(",");

const STORMWATER_OUT_FIELDS = [
  "FACILITY_ID",
  "FACILITY_NAME",
  "FACILITY_STATUS",
  "FACILITY_TYPE_CODE",
  "PERMIT_TYPE",
  "COUNTY_NAME",
].join(",");

const FACILITY_TYPE_LABELS: Record<string, string> = {
  DW: "Domestic wastewater",
  IW: "Industrial wastewater",
  CBP: "Concrete batch plant",
  UIC: "Underground injection control",
  PW: "Power plant wastewater",
  PM: "Phosphate management",
};

const STATUS_LABELS: Record<string, string> = {
  A: "Active",
  I: "Inactive",
  C: "Closed",
  U: "Under construction",
  P: "Proposed",
};

const STORMWATER_TYPE_LABELS: Record<string, string> = {
  CGP: "Construction generic permit",
  CGD: "Construction generic dewatering",
  MSP: "Multi-sector generic permit",
};

export class WafrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WafrError";
  }
}

export type NearbyWastewaterFacility = {
  name: string;
  facilityId: string | null;
  facilityType: string | null;
  status: string | null;
  npdesSurfaceDischarge: boolean | null;
  program: string | null;
  county: string | null;
  distanceMiles: number;
};

export type NearbyStormwaterFacility = {
  name: string;
  facilityId: string | null;
  status: string | null;
  permitType: string | null;
  facilityType: string | null;
  county: string | null;
  distanceMiles: number;
};

export type WafrResult = {
  wastewaterSearchRadiusMiles: number;
  stormwaterSearchRadiusMiles: number;
  nearbyWastewaterCount: number;
  nearestWastewater: NearbyWastewaterFacility[];
  nearbyStormwaterCount: number;
  nearestStormwater: NearbyStormwaterFacility[];
  source: "FDEP Wastewater Facility Regulation (WAFR)";
  retrievedAt: string;
};

type WastewaterFeature = {
  attributes?: {
    FACILITY_ID?: string | null;
    FACILITY_NAME?: string | null;
    FACILITY_TYPE?: string | null;
    FACILITY_STATUS?: string | null;
    NPDES?: string | null;
    ENVIRONMENTAL_INTEREST?: string | null;
    COUNTY_NAME?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

type StormwaterFeature = {
  attributes?: {
    FACILITY_ID?: string | null;
    FACILITY_NAME?: string | null;
    FACILITY_STATUS?: string | null;
    FACILITY_TYPE_CODE?: string | null;
    PERMIT_TYPE?: string | null;
    COUNTY_NAME?: string | null;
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
      throw new WafrError(
        "The wastewater lookup timed out. Please try again in a moment.",
      );
    }
    throw new WafrError(
      "We couldn't reach the FDEP wastewater (WAFR) service. Please try again later.",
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

function labeled(
  code: string | null,
  labels: Record<string, string>,
): string | null {
  if (!code) return null;
  return labels[code.toUpperCase()] ?? code;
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
    throw new WafrError(
      "The FDEP wastewater (WAFR) service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new WafrError(
      "The FDEP wastewater (WAFR) service returned an unexpected response.",
    );
  }
}

function nearbyQueryUrl(
  layerId: number,
  lat: number,
  lon: number,
  radiusMiles: number,
  outFields: string,
): string {
  const url = new URL(`${WAFR_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(radiusMiles));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", outFields);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("resultRecordCount", "2000");
  url.searchParams.set("f", "json");
  return url.toString();
}

async function lookupWastewaterFacilities(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyWastewaterCount: number;
  nearestWastewater: NearbyWastewaterFacility[];
}> {
  const data = await queryJson(
    nearbyQueryUrl(
      WASTEWATER_FACILITIES_LAYER_ID,
      lat,
      lon,
      WASTEWATER_RADIUS_MILES,
      FACILITY_OUT_FIELDS,
    ),
    timeoutMs,
  );
  if (data.error) {
    throw new WafrError(
      data.error.message ??
        "The FDEP wastewater (WAFR) service returned an error. Please try again later.",
    );
  }

  const scored: NearbyWastewaterFacility[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as WastewaterFeature[]) {
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (
      distanceMiles == null ||
      distanceMiles > WASTEWATER_RADIUS_MILES + 0.05
    ) {
      continue;
    }

    const facilityId = clean(feature.attributes?.FACILITY_ID);
    const key = facilityId ?? `${name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const npdes = clean(feature.attributes?.NPDES)?.toUpperCase();

    scored.push({
      name,
      facilityId,
      facilityType: labeled(
        clean(feature.attributes?.FACILITY_TYPE),
        FACILITY_TYPE_LABELS,
      ),
      status: labeled(clean(feature.attributes?.FACILITY_STATUS), STATUS_LABELS),
      npdesSurfaceDischarge: npdes == null ? null : npdes === "Y",
      program: clean(feature.attributes?.ENVIRONMENTAL_INTEREST),
      county: clean(feature.attributes?.COUNTY_NAME),
      distanceMiles: Math.min(distanceMiles, WASTEWATER_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyWastewaterCount: scored.length,
    nearestWastewater: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupStormwaterFacilities(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyStormwaterCount: number;
  nearestStormwater: NearbyStormwaterFacility[];
}> {
  const data = await queryJson(
    nearbyQueryUrl(
      NPDES_STORMWATER_LAYER_ID,
      lat,
      lon,
      STORMWATER_RADIUS_MILES,
      STORMWATER_OUT_FIELDS,
    ),
    timeoutMs,
  );
  if (data.error) {
    throw new WafrError(
      data.error.message ??
        "The FDEP wastewater (WAFR) service returned an error. Please try again later.",
    );
  }

  const scored: NearbyStormwaterFacility[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as StormwaterFeature[]) {
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!name) continue;

    const distanceMiles = distanceFromPointGeometry(lat, lon, feature.geometry);
    if (
      distanceMiles == null ||
      distanceMiles > STORMWATER_RADIUS_MILES + 0.05
    ) {
      continue;
    }

    const facilityId = clean(feature.attributes?.FACILITY_ID);
    const key = facilityId ?? `${name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      facilityId,
      status: labeled(clean(feature.attributes?.FACILITY_STATUS), STATUS_LABELS),
      permitType: clean(feature.attributes?.PERMIT_TYPE),
      facilityType: labeled(
        clean(feature.attributes?.FACILITY_TYPE_CODE),
        STORMWATER_TYPE_LABELS,
      ),
      county: clean(feature.attributes?.COUNTY_NAME),
      distanceMiles: Math.min(distanceMiles, STORMWATER_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyStormwaterCount: scored.length,
    nearestStormwater: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up nearby FDEP WAFR wastewater facilities within 2 miles and NPDES
 * stormwater facilities / activities within 0.5 mile.
 */
export async function lookupWafr(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<WafrResult> {
  const [wastewater, stormwater] = await Promise.all([
    lookupWastewaterFacilities(lat, lon, timeoutMs),
    lookupStormwaterFacilities(lat, lon, timeoutMs),
  ]);

  return {
    wastewaterSearchRadiusMiles: WASTEWATER_RADIUS_MILES,
    stormwaterSearchRadiusMiles: STORMWATER_RADIUS_MILES,
    nearbyWastewaterCount: wastewater.nearbyWastewaterCount,
    nearestWastewater: wastewater.nearestWastewater,
    nearbyStormwaterCount: stormwater.nearbyStormwaterCount,
    nearestStormwater: stormwater.nearestStormwater,
    source: "FDEP Wastewater Facility Regulation (WAFR)",
    retrievedAt: new Date().toISOString(),
  };
}
