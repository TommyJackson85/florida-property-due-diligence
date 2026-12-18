import { appUserAgent } from "@/lib/http/user-agent";

const UIC_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/WRM_UIC_PUBLIC/MapServer";

const CLASS_V_NON_ASR_LAYER_ID = 2;
const CLASS_V_ASR_LAYER_ID = 3;
const CLASS_I_LAYER_ID = 4;

const DEFAULT_TIMEOUT_MS = 20_000;
const CLASS_V_RADIUS_MILES = 0.5;
const CLASS_I_RADIUS_MILES = 5;
const MAX_NEARBY = 5;

const OUT_FIELDS = [
  "FACILITY_ID",
  "FACILITY_NAME",
  "FACILITY_STATUS",
  "ADDRESS",
  "CITY",
  "COUNTY_NAME",
  "WELL_NUMBER",
  "WELL_STATUS",
  "INJECTION_WELL_TYPE",
  "TOTAL_WELL_DEPTH",
].join(",");

export class UicError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UicError";
  }
}

export type NearbyUicFacility = {
  name: string;
  facilityId: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  facilityStatus: string | null;
  wellType: string | null;
  wellCount: number;
  distanceMiles: number;
};

export type UicResult = {
  classVSearchRadiusMiles: number;
  classISearchRadiusMiles: number;
  nearbyClassVFacilityCount: number;
  nearbyClassVWellCount: number;
  nearestClassV: NearbyUicFacility[];
  nearbyClassIFacilityCount: number;
  nearbyClassIWellCount: number;
  nearestClassI: NearbyUicFacility[];
  source: "FDEP Underground Injection Control";
  retrievedAt: string;
};

type UicFeature = {
  attributes?: {
    FACILITY_ID?: number | string | null;
    FACILITY_NAME?: string | null;
    FACILITY_STATUS?: string | null;
    ADDRESS?: string | null;
    CITY?: string | null;
    COUNTY_NAME?: string | null;
    WELL_NUMBER?: string | null;
    WELL_STATUS?: string | null;
    INJECTION_WELL_TYPE?: string | null;
    TOTAL_WELL_DEPTH?: number | null;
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
      throw new UicError(
        "The underground injection well lookup timed out. Please try again in a moment.",
      );
    }
    throw new UicError(
      "We couldn't reach the FDEP Underground Injection Control service. Please try again later.",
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new UicError(
      "The FDEP Underground Injection Control service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new UicError(
      "The FDEP Underground Injection Control service returned an unexpected response.",
    );
  }
}

function groupFacilities(
  features: UicFeature[],
  lat: number,
  lon: number,
  radiusMiles: number,
): NearbyUicFacility[] {
  const grouped = new Map<
    string,
    NearbyUicFacility & { typeCounts: Map<string, number> }
  >();

  for (const feature of features) {
    const name = clean(feature.attributes?.FACILITY_NAME);
    if (!name) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > radiusMiles + 0.05) continue;

    const facilityId = clean(feature.attributes?.FACILITY_ID);
    const key =
      facilityId ?? `${name}|${clean(feature.attributes?.ADDRESS) ?? ""}`;
    const wellType = clean(feature.attributes?.INJECTION_WELL_TYPE);
    const existing = grouped.get(key);
    if (existing) {
      existing.wellCount += 1;
      existing.distanceMiles = Math.min(existing.distanceMiles, distanceMiles);
      if (wellType) {
        existing.typeCounts.set(
          wellType,
          (existing.typeCounts.get(wellType) ?? 0) + 1,
        );
      }
      continue;
    }

    grouped.set(key, {
      name,
      facilityId,
      address: clean(feature.attributes?.ADDRESS),
      city: clean(feature.attributes?.CITY),
      county: clean(feature.attributes?.COUNTY_NAME),
      facilityStatus: clean(feature.attributes?.FACILITY_STATUS),
      wellType,
      wellCount: 1,
      distanceMiles: Math.min(distanceMiles, radiusMiles),
      typeCounts: new Map(wellType ? [[wellType, 1]] : []),
    });
  }

  return [...grouped.values()]
    .map((item) => {
      let wellType = item.wellType;
      let max = 0;
      for (const [type, count] of item.typeCounts) {
        if (count > max) {
          max = count;
          wellType = type;
        }
      }
      return {
        name: item.name,
        facilityId: item.facilityId,
        address: item.address,
        city: item.city,
        county: item.county,
        facilityStatus: item.facilityStatus,
        wellType,
        wellCount: item.wellCount,
        distanceMiles: item.distanceMiles,
      };
    })
    .sort((a, b) => a.distanceMiles - b.distanceMiles);
}

async function queryWells(
  layerId: number,
  lat: number,
  lon: number,
  radiusMiles: number,
  timeoutMs: number,
): Promise<UicFeature[]> {
  const url = new URL(`${UIC_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(radiusMiles));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("resultRecordCount", "2000");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new UicError(
      data.error.message ??
        "The FDEP Underground Injection Control service returned an error. Please try again later.",
    );
  }

  return (data.features ?? []) as UicFeature[];
}

/**
 * Look up FDEP Underground Injection Control wells: Class V (including ASR)
 * within 0.5 mile and Class I within 5 miles, grouped by facility.
 */
export async function lookupUic(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<UicResult> {
  const [classVNonAsr, classVAsr, classI] = await Promise.all([
    queryWells(
      CLASS_V_NON_ASR_LAYER_ID,
      lat,
      lon,
      CLASS_V_RADIUS_MILES,
      timeoutMs,
    ),
    queryWells(CLASS_V_ASR_LAYER_ID, lat, lon, CLASS_V_RADIUS_MILES, timeoutMs),
    queryWells(CLASS_I_LAYER_ID, lat, lon, CLASS_I_RADIUS_MILES, timeoutMs),
  ]);

  const classVFacilities = groupFacilities(
    [...classVNonAsr, ...classVAsr],
    lat,
    lon,
    CLASS_V_RADIUS_MILES,
  );
  const classIFacilities = groupFacilities(
    classI,
    lat,
    lon,
    CLASS_I_RADIUS_MILES,
  );

  return {
    classVSearchRadiusMiles: CLASS_V_RADIUS_MILES,
    classISearchRadiusMiles: CLASS_I_RADIUS_MILES,
    nearbyClassVFacilityCount: classVFacilities.length,
    nearbyClassVWellCount: classVFacilities.reduce(
      (sum, facility) => sum + facility.wellCount,
      0,
    ),
    nearestClassV: classVFacilities.slice(0, MAX_NEARBY),
    nearbyClassIFacilityCount: classIFacilities.length,
    nearbyClassIWellCount: classIFacilities.reduce(
      (sum, facility) => sum + facility.wellCount,
      0,
    ),
    nearestClassI: classIFacilities.slice(0, MAX_NEARBY),
    source: "FDEP Underground Injection Control",
    retrievedAt: new Date().toISOString(),
  };
}
