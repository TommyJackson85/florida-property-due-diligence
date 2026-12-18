import { appUserAgent } from "@/lib/http/user-agent";

const CHAZ_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/CHAZ/MapServer";

const CHAZ_FACILITIES_LAYER_ID = 5;

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 0.5;
const MAX_NEARBY = 5;

const OUT_FIELDS = [
  "ME_NAME",
  "HANDLER_ID",
  "PHYS_ADDRESS_1",
  "PHYS_CITY",
  "COUNTY_NAME",
  "GENERATOR",
  "ME_TYPE_ID",
  "EI_TYPE_ID",
].join(",");

const GENERATOR_LABELS: Record<string, string> = {
  LQG: "Large quantity generator",
  SQG: "Small quantity generator",
  CES: "Conditionally exempt / very small quantity generator",
  CESQG: "Conditionally exempt / very small quantity generator",
  VSQG: "Very small quantity generator",
  NHR: "Non-handler / not currently generating",
  CLO: "Closed",
};

export class HazwasteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HazwasteError";
  }
}

export type NearbyHazwasteFacility = {
  name: string;
  handlerId: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  generatorStatus: string | null;
  facilityType: string | null;
  distanceMiles: number;
};

export type HazwasteResult = {
  searchRadiusMiles: number;
  nearbyCount: number;
  nearest: NearbyHazwasteFacility[];
  source: "FDEP CHAZ Hazardous Waste Facilities";
  retrievedAt: string;
};

type ChazFeature = {
  attributes?: {
    ME_NAME?: string | null;
    HANDLER_ID?: string | null;
    PHYS_ADDRESS_1?: string | null;
    PHYS_CITY?: string | null;
    COUNTY_NAME?: string | null;
    GENERATOR?: string | null;
    ME_TYPE_ID?: string | null;
    EI_TYPE_ID?: string | null;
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
      throw new HazwasteError(
        "The hazardous waste lookup timed out. Please try again in a moment.",
      );
    }
    throw new HazwasteError(
      "We couldn't reach the FDEP hazardous waste (CHAZ) service. Please try again later.",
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

function generatorLabel(code: string | null): string | null {
  if (!code) return null;
  return GENERATOR_LABELS[code.toUpperCase()] ?? code;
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
    throw new HazwasteError(
      "The FDEP hazardous waste (CHAZ) service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new HazwasteError(
      "The FDEP hazardous waste (CHAZ) service returned an unexpected response.",
    );
  }
}

/**
 * Look up nearby FDEP CHAZ hazardous-waste facilities within 0.5 mile.
 */
export async function lookupHazwaste(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<HazwasteResult> {
  const url = new URL(`${CHAZ_MAP_SERVER}/${CHAZ_FACILITIES_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new HazwasteError(
      data.error.message ??
        "The FDEP hazardous waste (CHAZ) service returned an error. Please try again later.",
    );
  }

  const scored: NearbyHazwasteFacility[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as ChazFeature[]) {
    const name = clean(feature.attributes?.ME_NAME);
    if (!name) continue;

    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > SEARCH_RADIUS_MILES + 0.05) continue;

    const handlerId = clean(feature.attributes?.HANDLER_ID);
    const key = `${handlerId ?? ""}|${name}|${distanceMiles}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      handlerId,
      address: clean(feature.attributes?.PHYS_ADDRESS_1),
      city: clean(feature.attributes?.PHYS_CITY),
      county: clean(feature.attributes?.COUNTY_NAME),
      generatorStatus: generatorLabel(clean(feature.attributes?.GENERATOR)),
      facilityType:
        clean(feature.attributes?.ME_TYPE_ID) ??
        clean(feature.attributes?.EI_TYPE_ID),
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
    source: "FDEP CHAZ Hazardous Waste Facilities",
    retrievedAt: new Date().toISOString(),
  };
}
