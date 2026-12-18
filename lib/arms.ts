import { appUserAgent } from "@/lib/http/user-agent";

const ARMS_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/ARMS/MapServer";

const FACILITIES_LAYER_ID = 0;
const AIR_QUALITY_LAYER_ID = 4;

const DEFAULT_TIMEOUT_MS = 20_000;
const FACILITY_SEARCH_RADIUS_MILES = 1;
const AIR_QUALITY_SEARCH_RADIUS_MILES = 5;
const MAX_NEARBY = 5;

const FACILITY_OUT_FIELDS = [
  "AIRS_ID",
  "NAME",
  "OWNER",
  "STATUS",
  "FACILITY_TYPE",
  "STREET",
  "CITY",
  "ZIP_5",
  "TV",
  "SNTV",
  "SIC",
  "VOC_ACT_EMIS",
  "NOX_ACT_EMIS",
  "PM10_ACT_EMIS",
  "CO_ACT_EMIS",
  "SO2_ACT_EMIS",
].join(",");

const AIR_QUALITY_OUT_FIELDS = [
  "SITE_ID",
  "LONGNAME",
  "AQI_VALUE",
  "AQI_CATEGORY",
  "RESP_POLLUTANT",
  "HOURLY_DETAIL_URL",
  "PM25_DAILY_AVG",
  "O3_HIGHEST_8HR",
  "NO2_HIGHEST_1HR",
].join(",");

export class ArmsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArmsError";
  }
}

export type NearbyArmsFacility = {
  name: string;
  airsId: string | null;
  owner: string | null;
  status: string | null;
  facilityType: string | null;
  address: string | null;
  city: string | null;
  zip: string | null;
  titleV: boolean;
  vocTons: number | null;
  noxTons: number | null;
  pm10Tons: number | null;
  distanceMiles: number;
};

export type NearbyAirQualityMonitor = {
  name: string;
  siteId: string | null;
  aqiValue: number | null;
  aqiCategory: string | null;
  responsiblePollutant: string | null;
  detailUrl: string | null;
  distanceMiles: number;
};

export type ArmsResult = {
  facilitySearchRadiusMiles: number;
  airQualitySearchRadiusMiles: number;
  nearbyFacilityCount: number;
  nearbyActiveCount: number;
  nearestFacilities: NearbyArmsFacility[];
  nearbyMonitorCount: number;
  nearestMonitors: NearbyAirQualityMonitor[];
  highestAqiValue: number | null;
  highestAqiCategory: string | null;
  source: "FDEP Air Resource Management (ARMS)";
  retrievedAt: string;
};

type FacilityFeature = {
  attributes?: {
    AIRS_ID?: string | null;
    NAME?: string | null;
    OWNER?: string | null;
    STATUS?: string | null;
    FACILITY_TYPE?: string | null;
    STREET?: string | null;
    CITY?: string | null;
    ZIP_5?: string | null;
    TV?: string | null;
    SNTV?: string | null;
    SIC?: string | null;
    VOC_ACT_EMIS?: number | null;
    NOX_ACT_EMIS?: number | null;
    PM10_ACT_EMIS?: number | null;
    CO_ACT_EMIS?: number | null;
    SO2_ACT_EMIS?: number | null;
  };
  geometry?: { x?: number; y?: number };
};

type AirQualityFeature = {
  attributes?: {
    SITE_ID?: string | number | null;
    LONGNAME?: string | null;
    AQI_VALUE?: number | null;
    AQI_CATEGORY?: string | null;
    RESP_POLLUTANT?: string | null;
    HOURLY_DETAIL_URL?: string | null;
    PM25_DAILY_AVG?: number | null;
    O3_HIGHEST_8HR?: number | null;
    NO2_HIGHEST_1HR?: number | null;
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
      throw new ArmsError(
        "The air quality / ARMS lookup timed out. Please try again in a moment.",
      );
    }
    throw new ArmsError(
      "We couldn't reach the FDEP air resource management service. Please try again later.",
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
    throw new ArmsError(
      "The FDEP air resource management service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ArmsError(
      "The FDEP air resource management service returned an unexpected response.",
    );
  }
}

async function lookupNearbyFacilities(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyFacilityCount: number;
  nearbyActiveCount: number;
  nearestFacilities: NearbyArmsFacility[];
}> {
  const url = new URL(`${ARMS_MAP_SERVER}/${FACILITIES_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(FACILITY_SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", FACILITY_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ArmsError(
      data.error.message ??
        "The FDEP air resource management service returned an error. Please try again later.",
    );
  }

  const scored: NearbyArmsFacility[] = [];
  const seen = new Set<string>();
  let nearbyActiveCount = 0;

  for (const feature of (data.features ?? []) as FacilityFeature[]) {
    const name = clean(feature.attributes?.NAME);
    if (!name) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > FACILITY_SEARCH_RADIUS_MILES + 0.05) continue;

    const airsId = clean(feature.attributes?.AIRS_ID);
    const key = airsId ?? `${name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const status = clean(feature.attributes?.STATUS);
    if (status?.toUpperCase() === "ACTIVE") nearbyActiveCount += 1;

    const tv = clean(feature.attributes?.TV)?.toUpperCase();
    scored.push({
      name,
      airsId,
      owner: clean(feature.attributes?.OWNER),
      status,
      facilityType: clean(feature.attributes?.FACILITY_TYPE),
      address: clean(feature.attributes?.STREET),
      city: clean(feature.attributes?.CITY),
      zip: clean(feature.attributes?.ZIP_5),
      titleV: tv === "Y" || tv === "YES",
      vocTons: asNumber(feature.attributes?.VOC_ACT_EMIS),
      noxTons: asNumber(feature.attributes?.NOX_ACT_EMIS),
      pm10Tons: asNumber(feature.attributes?.PM10_ACT_EMIS),
      distanceMiles: Math.min(distanceMiles, FACILITY_SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => {
    const aActive = a.status?.toUpperCase() === "ACTIVE" ? 0 : 1;
    const bActive = b.status?.toUpperCase() === "ACTIVE" ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return a.distanceMiles - b.distanceMiles;
  });

  return {
    nearbyFacilityCount: scored.length,
    nearbyActiveCount,
    nearestFacilities: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupNearbyMonitors(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyMonitorCount: number;
  nearestMonitors: NearbyAirQualityMonitor[];
  highestAqiValue: number | null;
  highestAqiCategory: string | null;
}> {
  const url = new URL(`${ARMS_MAP_SERVER}/${AIR_QUALITY_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(AIR_QUALITY_SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", AIR_QUALITY_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ArmsError(
      data.error.message ??
        "The FDEP air resource management service returned an error. Please try again later.",
    );
  }

  const scored: NearbyAirQualityMonitor[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as AirQualityFeature[]) {
    const name = clean(feature.attributes?.LONGNAME);
    if (!name) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > AIR_QUALITY_SEARCH_RADIUS_MILES + 0.05) continue;

    const siteId = clean(feature.attributes?.SITE_ID);
    const key = siteId ?? name;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      siteId,
      aqiValue: asNumber(feature.attributes?.AQI_VALUE),
      aqiCategory: clean(feature.attributes?.AQI_CATEGORY),
      responsiblePollutant: clean(feature.attributes?.RESP_POLLUTANT),
      detailUrl: clean(feature.attributes?.HOURLY_DETAIL_URL),
      distanceMiles: Math.min(distanceMiles, AIR_QUALITY_SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);

  let highestAqiValue: number | null = null;
  let highestAqiCategory: string | null = null;
  for (const monitor of scored) {
    if (monitor.aqiValue == null) continue;
    if (highestAqiValue == null || monitor.aqiValue > highestAqiValue) {
      highestAqiValue = monitor.aqiValue;
      highestAqiCategory = monitor.aqiCategory;
    }
  }

  return {
    nearbyMonitorCount: scored.length,
    nearestMonitors: scored.slice(0, MAX_NEARBY),
    highestAqiValue,
    highestAqiCategory,
  };
}

/**
 * Look up nearby FDEP ARMS air facilities within 1 mile and current air-quality
 * monitors within 5 miles.
 */
export async function lookupArms(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ArmsResult> {
  const [facilities, monitors] = await Promise.all([
    lookupNearbyFacilities(lat, lon, timeoutMs),
    lookupNearbyMonitors(lat, lon, timeoutMs),
  ]);

  return {
    facilitySearchRadiusMiles: FACILITY_SEARCH_RADIUS_MILES,
    airQualitySearchRadiusMiles: AIR_QUALITY_SEARCH_RADIUS_MILES,
    nearbyFacilityCount: facilities.nearbyFacilityCount,
    nearbyActiveCount: facilities.nearbyActiveCount,
    nearestFacilities: facilities.nearestFacilities,
    nearbyMonitorCount: monitors.nearbyMonitorCount,
    nearestMonitors: monitors.nearestMonitors,
    highestAqiValue: monitors.highestAqiValue,
    highestAqiCategory: monitors.highestAqiCategory,
    source: "FDEP Air Resource Management (ARMS)",
    retrievedAt: new Date().toISOString(),
  };
}
