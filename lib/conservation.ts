import { appUserAgent } from "@/lib/http/user-agent";

const STATE_OWNED_LANDS_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/STATE_OWNED_LANDS/MapServer";

const STATE_OWNED_LAYER_ID = 0;
const EASEMENT_LAYER_ID = 1;
const CONSERVATION_OWNED_LAYER_ID = 2;

/** Slightly above other layers: this lookup fans out to three PIP queries + nearby. */
const DEFAULT_TIMEOUT_MS = 20_000;
const SEARCH_RADIUS_MILES = 0.5;
const MAX_NEARBY = 5;
/** Degrees of simplification for distance ranking (~50m). */
const GEOMETRY_SIMPLIFY_OFFSET = 0.0005;

const CONSERVATION_OWNED_OUT_FIELDS = [
  "PROJECT_NAME",
  "AGENCY_NAME",
  "OWNER_TYPE_NAME",
  "INVENTORY_ACRES_NBR",
  "PUBLIC_ACCESSIBLE_IND_TEXT",
].join(",");

const EASEMENT_OUT_FIELDS = [
  "LOCATION_NAME",
  "AGENCY_NAME",
  "GRANTEE_TYPE_NAME",
  "INVENTORY_ACRES_NBR",
].join(",");

const STATE_OWNED_OUT_FIELDS = [
  "PROJECT_NAME",
  "MANAGING_AGENCY_NAME",
  "AUTHORIZED_AGENCY_NAME",
  "ACRES",
  "CONSERVATION_STATUS_IND",
].join(",");

export class ConservationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConservationError";
  }
}

export type NearbyConservationLand = {
  name: string;
  agency: string | null;
  ownerType: string | null;
  acres: number | null;
  distanceMiles: number;
};

export type ConservationResult = {
  searchRadiusMiles: number;
  inConservationOwnedLand: boolean;
  conservationSiteName: string | null;
  managingAgency: string | null;
  ownerType: string | null;
  acres: number | null;
  publicAccess: string | null;
  inConservationEasement: boolean;
  easementName: string | null;
  easementAgency: string | null;
  easementAcres: number | null;
  inStateOwnedLand: boolean;
  stateOwnedProjectName: string | null;
  stateOwnedManagingAgency: string | null;
  stateOwnedAcres: number | null;
  nearbyCount: number;
  nearest: NearbyConservationLand[];
  source: "FDEP FL-SOLARIS Conservation / State Lands";
  retrievedAt: string;
};

type ConservationOwnedFeature = {
  attributes?: {
    PROJECT_NAME?: string | null;
    AGENCY_NAME?: string | null;
    OWNER_TYPE_NAME?: string | null;
    INVENTORY_ACRES_NBR?: number | null;
    PUBLIC_ACCESSIBLE_IND_TEXT?: string | null;
  };
  geometry?: {
    rings?: number[][][];
  };
};

type EasementFeature = {
  attributes?: {
    LOCATION_NAME?: string | null;
    AGENCY_NAME?: string | null;
    GRANTEE_TYPE_NAME?: string | null;
    INVENTORY_ACRES_NBR?: number | null;
  };
};

type StateOwnedFeature = {
  attributes?: {
    PROJECT_NAME?: string | null;
    MANAGING_AGENCY_NAME?: string | null;
    AUTHORIZED_AGENCY_NAME?: string | null;
    ACRES?: number | null;
    CONSERVATION_STATUS_IND?: string | number | null;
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
      throw new ConservationError(
        "The conservation / state lands lookup timed out. Please try again in a moment.",
      );
    }
    throw new ConservationError(
      "We couldn't reach the FDEP conservation / state lands service. Please try again later.",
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

function publicAccessLabel(code: string | null): string | null {
  if (!code) return null;
  const normalized = code.trim().toUpperCase();
  if (normalized === "Y" || normalized === "YES") return "Yes";
  if (normalized === "N" || normalized === "NO") return "No";
  if (normalized === "U") return "Unknown / unrestricted not stated";
  return code;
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

/** Approximate distance to a polygon using sampled ring vertices. */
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
    throw new ConservationError(
      "The FDEP conservation / state lands service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ConservationError(
      "The FDEP conservation / state lands service returned an unexpected response.",
    );
  }
}

async function lookupConservationOwnedAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inConservationOwnedLand: boolean;
  conservationSiteName: string | null;
  managingAgency: string | null;
  ownerType: string | null;
  acres: number | null;
  publicAccess: string | null;
}> {
  const url = new URL(
    `${STATE_OWNED_LANDS_MAP_SERVER}/${CONSERVATION_OWNED_LAYER_ID}/query`,
  );
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", CONSERVATION_OWNED_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ConservationError(
      data.error.message ??
        "The FDEP conservation / state lands service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as ConservationOwnedFeature | null;
  if (!feature) {
    return {
      inConservationOwnedLand: false,
      conservationSiteName: null,
      managingAgency: null,
      ownerType: null,
      acres: null,
      publicAccess: null,
    };
  }

  return {
    inConservationOwnedLand: true,
    conservationSiteName: clean(feature.attributes?.PROJECT_NAME),
    managingAgency: clean(feature.attributes?.AGENCY_NAME),
    ownerType: clean(feature.attributes?.OWNER_TYPE_NAME),
    acres: asFiniteNumber(feature.attributes?.INVENTORY_ACRES_NBR),
    publicAccess: publicAccessLabel(
      clean(feature.attributes?.PUBLIC_ACCESSIBLE_IND_TEXT),
    ),
  };
}

async function lookupEasementAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inConservationEasement: boolean;
  easementName: string | null;
  easementAgency: string | null;
  easementAcres: number | null;
}> {
  const url = new URL(
    `${STATE_OWNED_LANDS_MAP_SERVER}/${EASEMENT_LAYER_ID}/query`,
  );
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", EASEMENT_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ConservationError(
      data.error.message ??
        "The FDEP conservation / state lands service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as EasementFeature | null;
  if (!feature) {
    return {
      inConservationEasement: false,
      easementName: null,
      easementAgency: null,
      easementAcres: null,
    };
  }

  return {
    inConservationEasement: true,
    easementName: clean(feature.attributes?.LOCATION_NAME),
    easementAgency: clean(feature.attributes?.AGENCY_NAME),
    easementAcres: asFiniteNumber(feature.attributes?.INVENTORY_ACRES_NBR),
  };
}

async function lookupStateOwnedAtPoint(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{
  inStateOwnedLand: boolean;
  stateOwnedProjectName: string | null;
  stateOwnedManagingAgency: string | null;
  stateOwnedAcres: number | null;
}> {
  const url = new URL(
    `${STATE_OWNED_LANDS_MAP_SERVER}/${STATE_OWNED_LAYER_ID}/query`,
  );
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", STATE_OWNED_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ConservationError(
      data.error.message ??
        "The FDEP conservation / state lands service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as StateOwnedFeature | null;
  if (!feature) {
    return {
      inStateOwnedLand: false,
      stateOwnedProjectName: null,
      stateOwnedManagingAgency: null,
      stateOwnedAcres: null,
    };
  }

  return {
    inStateOwnedLand: true,
    stateOwnedProjectName: clean(feature.attributes?.PROJECT_NAME),
    stateOwnedManagingAgency:
      clean(feature.attributes?.MANAGING_AGENCY_NAME) ??
      clean(feature.attributes?.AUTHORIZED_AGENCY_NAME),
    stateOwnedAcres: asFiniteNumber(feature.attributes?.ACRES),
  };
}

async function lookupNearbyConservationOwned(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ nearbyCount: number; nearest: NearbyConservationLand[] }> {
  const url = new URL(
    `${STATE_OWNED_LANDS_MAP_SERVER}/${CONSERVATION_OWNED_LAYER_ID}/query`,
  );
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", CONSERVATION_OWNED_OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new ConservationError(
      data.error.message ??
        "The FDEP conservation / state lands service returned an error. Please try again later.",
    );
  }

  const scored: NearbyConservationLand[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as ConservationOwnedFeature[]) {
    const name = clean(feature.attributes?.PROJECT_NAME);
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

    const agency = clean(feature.attributes?.AGENCY_NAME);
    const ownerType = clean(feature.attributes?.OWNER_TYPE_NAME);
    const acres = asFiniteNumber(feature.attributes?.INVENTORY_ACRES_NBR);
    const key = `${name}|${agency ?? ""}|${acres ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    scored.push({
      name,
      agency,
      ownerType,
      acres,
      distanceMiles: Math.min(distance, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);
  return {
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
  };
}

/**
 * Look up FDEP FL-SOLARIS conservation owned lands, easements, and state-owned
 * lands at a point, plus nearby conservation owned lands within 0.5 mile.
 */
export async function lookupConservation(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ConservationResult> {
  const [owned, easement, stateOwned, nearby] = await Promise.all([
    lookupConservationOwnedAtPoint(lat, lon, timeoutMs),
    lookupEasementAtPoint(lat, lon, timeoutMs),
    lookupStateOwnedAtPoint(lat, lon, timeoutMs),
    lookupNearbyConservationOwned(lat, lon, timeoutMs),
  ]);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    inConservationOwnedLand: owned.inConservationOwnedLand,
    conservationSiteName: owned.conservationSiteName,
    managingAgency: owned.managingAgency,
    ownerType: owned.ownerType,
    acres: owned.acres,
    publicAccess: owned.publicAccess,
    inConservationEasement: easement.inConservationEasement,
    easementName: easement.easementName,
    easementAgency: easement.easementAgency,
    easementAcres: easement.easementAcres,
    inStateOwnedLand: stateOwned.inStateOwnedLand,
    stateOwnedProjectName: stateOwned.stateOwnedProjectName,
    stateOwnedManagingAgency: stateOwned.stateOwnedManagingAgency,
    stateOwnedAcres: stateOwned.stateOwnedAcres,
    nearbyCount: nearby.nearbyCount,
    nearest: nearby.nearest,
    source: "FDEP FL-SOLARIS Conservation / State Lands",
    retrievedAt: new Date().toISOString(),
  };
}
