import { appUserAgent } from "@/lib/http/user-agent";

const MITIGATION_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/MITIGATION_BANKS/MapServer";

const BANK_LAYER_ID = 0;
const SERVICE_AREA_LAYER_ID = 1;

const DEFAULT_TIMEOUT_MS = 25_000;
const SEARCH_RADIUS_MILES = 25;
const MAX_NEARBY = 5;
const MAX_SERVICE_AREAS = 5;
/** Degrees of simplification for distance ranking (~100m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.001;

const BANK_OUT_FIELDS = [
  "BANK_NAME",
  "SITE_ID",
  "COUNTY_1",
  "COUNTY_2",
  "PERMITTING_AGENCY",
  "MBI_STATUS",
  "TOTAL_ACRES",
  "POTENTIAL_CREDITS",
  "BANK_WEBSITE",
  "PERMIT_LINK",
].join(",");

const SERVICE_AREA_OUT_FIELDS = [
  "BANK_NAME",
  "SITE_ID",
  "PERMITTING_AGENCY",
  "BANK_WEBSITE",
  "BANK_CONTACT",
  "BANK_PHONE",
].join(",");

export class MitigationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MitigationError";
  }
}

export type MitigationServiceArea = {
  name: string;
  siteId: string | null;
  permittingAgency: string | null;
  website: string | null;
  contact: string | null;
  phone: string | null;
};

export type NearbyMitigationBank = {
  name: string;
  siteId: string | null;
  county: string | null;
  permittingAgency: string | null;
  status: string | null;
  acres: number | null;
  potentialCredits: number | null;
  website: string | null;
  distanceMiles: number;
};

export type MitigationResult = {
  searchRadiusMiles: number;
  inServiceArea: boolean;
  serviceAreaCount: number;
  serviceAreas: MitigationServiceArea[];
  nearbyBankCount: number;
  nearestBanks: NearbyMitigationBank[];
  source: "FDEP Mitigation Banks";
  retrievedAt: string;
};

type BankFeature = {
  attributes?: {
    BANK_NAME?: string | null;
    SITE_ID?: string | null;
    COUNTY_1?: string | null;
    COUNTY_2?: string | null;
    PERMITTING_AGENCY?: string | null;
    MBI_STATUS?: string | null;
    TOTAL_ACRES?: number | null;
    POTENTIAL_CREDITS?: number | null;
    BANK_WEBSITE?: string | null;
    PERMIT_LINK?: string | null;
  };
  geometry?: { rings?: number[][][] };
};

type ServiceAreaFeature = {
  attributes?: {
    BANK_NAME?: string | null;
    SITE_ID?: string | null;
    PERMITTING_AGENCY?: string | null;
    BANK_WEBSITE?: string | null;
    BANK_CONTACT?: string | null;
    BANK_PHONE?: string | null;
  };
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
      throw new MitigationError(
        "The mitigation bank lookup timed out. Please try again in a moment.",
      );
    }
    throw new MitigationError(
      "We couldn't reach the FDEP mitigation bank service. Please try again later.",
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
    throw new MitigationError(
      "The FDEP mitigation bank service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new MitigationError(
      "The FDEP mitigation bank service returned an unexpected response.",
    );
  }
}

async function lookupServiceAreasAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inServiceArea: boolean;
  serviceAreaCount: number;
  serviceAreas: MitigationServiceArea[];
}> {
  const url = new URL(`${MITIGATION_MAP_SERVER}/${SERVICE_AREA_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", SERVICE_AREA_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new MitigationError(
      data.error.message ??
        "The FDEP mitigation bank service returned an error. Please try again later.",
    );
  }

  const areas: MitigationServiceArea[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as ServiceAreaFeature[]) {
    const name = clean(feature.attributes?.BANK_NAME);
    if (!name) continue;

    const siteId = clean(feature.attributes?.SITE_ID);
    const key = siteId ?? name;
    if (seen.has(key)) continue;
    seen.add(key);

    areas.push({
      name,
      siteId,
      permittingAgency: clean(feature.attributes?.PERMITTING_AGENCY),
      website: clean(feature.attributes?.BANK_WEBSITE),
      contact: clean(feature.attributes?.BANK_CONTACT),
      phone: clean(feature.attributes?.BANK_PHONE),
    });
  }

  areas.sort((a, b) => a.name.localeCompare(b.name));

  return {
    inServiceArea: areas.length > 0,
    serviceAreaCount: areas.length,
    serviceAreas: areas.slice(0, MAX_SERVICE_AREAS),
  };
}

async function lookupNearbyBanks(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearbyBankCount: number;
  nearestBanks: NearbyMitigationBank[];
}> {
  const url = new URL(`${MITIGATION_MAP_SERVER}/${BANK_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", BANK_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new MitigationError(
      data.error.message ??
        "The FDEP mitigation bank service returned an error. Please try again later.",
    );
  }

  const scored: NearbyMitigationBank[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as BankFeature[]) {
    const name = clean(feature.attributes?.BANK_NAME);
    if (!name) continue;

    const distanceMiles = distanceToRingsMiles(
      lat,
      lon,
      feature.geometry?.rings,
    );
    const distance =
      distanceMiles == null
        ? SEARCH_RADIUS_MILES
        : Math.max(0, Math.round(distanceMiles * 1000) / 1000);
    if (distance > SEARCH_RADIUS_MILES + 0.05) continue;

    const siteId = clean(feature.attributes?.SITE_ID);
    const key = siteId ?? name;
    if (seen.has(key)) continue;
    seen.add(key);

    const acres = feature.attributes?.TOTAL_ACRES;
    const credits = feature.attributes?.POTENTIAL_CREDITS;
    const county1 = clean(feature.attributes?.COUNTY_1);
    const county2 = clean(feature.attributes?.COUNTY_2);
    const county =
      county1 && county2 && county1 !== county2
        ? `${county1} / ${county2}`
        : county1;

    scored.push({
      name,
      siteId,
      county,
      permittingAgency: clean(feature.attributes?.PERMITTING_AGENCY),
      status: clean(feature.attributes?.MBI_STATUS),
      acres: typeof acres === "number" && Number.isFinite(acres) ? acres : null,
      potentialCredits:
        typeof credits === "number" && Number.isFinite(credits) ? credits : null,
      website: clean(feature.attributes?.BANK_WEBSITE),
      distanceMiles: Math.min(distance, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyBankCount: scored.length,
    nearestBanks: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP mitigation bank service areas at a point and nearby bank
 * polygons within 25 miles.
 */
export async function lookupMitigation(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MitigationResult> {
  const [serviceAreas, banks] = await Promise.all([
    lookupServiceAreasAtPoint(lat, lon, timeoutMs),
    lookupNearbyBanks(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inServiceArea: serviceAreas.inServiceArea,
    serviceAreaCount: serviceAreas.serviceAreaCount,
    serviceAreas: serviceAreas.serviceAreas,
    nearbyBankCount: banks.nearbyBankCount,
    nearestBanks: banks.nearestBanks,
    source: "FDEP Mitigation Banks",
    retrievedAt: new Date().toISOString(),
  };
}
