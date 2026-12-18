import { appUserAgent } from "@/lib/http/user-agent";

const ERP_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/ERP/MapServer";

const ERP_PA_LAYER_ID = 3;
const ERP_EASEMENT_LAYER_ID = 5;

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 0.5;
const MAX_NEARBY = 5;

const PERMIT_OUT_FIELDS = [
  "APP_NO",
  "PROJ_NAME",
  "SITE_NAME",
  "APP_NAME",
  "PER_TYPE",
  "PER_DESC",
  "AGENCY_ACT",
  "ADDRESS",
  "CITY",
].join(",");

const EASEMENT_OUT_FIELDS = ["FEATNAME", "TYPE", "LEG_ACRE", "COUNTY"].join(
  ",",
);

export class ErpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErpError";
  }
}

export type NearbyErpPermit = {
  applicationNumber: string | null;
  projectName: string;
  siteName: string | null;
  applicant: string | null;
  permitType: string | null;
  description: string | null;
  agencyAction: string | null;
  address: string | null;
  city: string | null;
  distanceMiles: number;
};

export type ErpResult = {
  searchRadiusMiles: number;
  nearbyCount: number;
  nearest: NearbyErpPermit[];
  nearConservationEasement: boolean;
  easementName: string | null;
  easementType: string | null;
  easementAcres: number | null;
  source: "FDEP Environmental Resource Permits";
  retrievedAt: string;
};

type PermitFeature = {
  attributes?: {
    APP_NO?: string | null;
    PROJ_NAME?: string | null;
    SITE_NAME?: string | null;
    APP_NAME?: string | null;
    PER_TYPE?: string | null;
    PER_DESC?: string | null;
    AGENCY_ACT?: string | null;
    ADDRESS?: string | null;
    CITY?: string | null;
  };
  geometry?: { x?: number; y?: number };
};

type EasementFeature = {
  attributes?: {
    FEATNAME?: string | null;
    TYPE?: string | null;
    LEG_ACRE?: number | null;
    COUNTY?: string | null;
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
      throw new ErpError(
        "The Environmental Resource Permit lookup timed out. Please try again in a moment.",
      );
    }
    throw new ErpError(
      "We couldn't reach the FDEP Environmental Resource Permit service. Please try again later.",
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new ErpError(
      "The FDEP Environmental Resource Permit service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ErpError(
      "The FDEP Environmental Resource Permit service returned an unexpected response.",
    );
  }
}

async function lookupNearbyPermits(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyErpPermit[] }> {
  const url = new URL(`${ERP_MAP_SERVER}/${ERP_PA_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", PERMIT_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ErpError(
      data.error.message ??
        "The FDEP Environmental Resource Permit service returned an error. Please try again later.",
    );
  }

  const scored: NearbyErpPermit[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as PermitFeature[]) {
    const projectName =
      clean(feature.attributes?.PROJ_NAME) ??
      clean(feature.attributes?.SITE_NAME);
    if (!projectName) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > SEARCH_RADIUS_MILES + 0.05) continue;

    const applicationNumber = clean(feature.attributes?.APP_NO);
    const key = `${applicationNumber ?? ""}|${projectName}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      applicationNumber,
      projectName,
      siteName: clean(feature.attributes?.SITE_NAME),
      applicant: clean(feature.attributes?.APP_NAME),
      permitType: clean(feature.attributes?.PER_TYPE),
      description: clean(feature.attributes?.PER_DESC),
      agencyAction: clean(feature.attributes?.AGENCY_ACT),
      address: clean(feature.attributes?.ADDRESS),
      city: clean(feature.attributes?.CITY),
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
  };
}

async function lookupEasementAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  nearConservationEasement: boolean;
  easementName: string | null;
  easementType: string | null;
  easementAcres: number | null;
}> {
  const url = new URL(`${ERP_MAP_SERVER}/${ERP_EASEMENT_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", EASEMENT_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ErpError(
      data.error.message ??
        "The FDEP Environmental Resource Permit service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as EasementFeature | null;
  if (!feature) {
    return {
      nearConservationEasement: false,
      easementName: null,
      easementType: null,
      easementAcres: null,
    };
  }

  return {
    nearConservationEasement: true,
    easementName: clean(feature.attributes?.FEATNAME),
    easementType: clean(feature.attributes?.TYPE),
    easementAcres: asFiniteNumber(feature.attributes?.LEG_ACRE),
  };
}

/**
 * Look up nearby FDEP Environmental Resource Permits (from PA) within 0.5 mile
 * and whether an ERP conservation easement point is within that radius.
 */
export async function lookupErp(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ErpResult> {
  const [permits, easement] = await Promise.all([
    lookupNearbyPermits(lat, lon, timeoutMs),
    lookupEasementAtPoint(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyCount: permits.nearbyCount,
    nearest: permits.nearest,
    nearConservationEasement: easement.nearConservationEasement,
    easementName: easement.easementName,
    easementType: easement.easementType,
    easementAcres: easement.easementAcres,
    source: "FDEP Environmental Resource Permits",
    retrievedAt: new Date().toISOString(),
  };
}
