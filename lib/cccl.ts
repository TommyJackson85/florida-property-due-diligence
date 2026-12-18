import { appUserAgent } from "@/lib/http/user-agent";

const CCCL_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/COASTAL_ENV_PERM/MapServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 1;
const CCCL_LAYER_NAME = "Coastal Construction Control Lines";
/** Degrees of simplification for distance ranking. */
const GEOMETRY_SIMPLIFY_OFFSET = 0.0002;

const OUT_FIELDS = ["COUNTY", "YEAR"].join(",");

export class CcclError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CcclError";
  }
}

export type CcclResult = {
  searchRadiusMiles: number;
  nearCccl: boolean;
  nearestDistanceMiles: number | null;
  county: string | null;
  establishedYear: string | null;
  source: "FDEP Coastal Construction Control Line";
  retrievedAt: string;
};

type CcclFeature = {
  attributes?: {
    COUNTY?: string | null;
    YEAR?: string | null;
  };
  geometry?: {
    paths?: number[][][];
  };
};

let cachedLayerId: number | undefined;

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
      throw new CcclError(
        "The coastal construction control line lookup timed out. Please try again in a moment.",
      );
    }
    throw new CcclError(
      "We couldn't reach the FDEP coastal construction control line service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function clean(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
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

/** Approximate distance to a polyline using sampled path vertices. */
function distanceToPathsMiles(
  lat: number,
  lon: number,
  paths: number[][][] | undefined,
): number | null {
  if (!paths?.length) return null;

  let min = Number.POSITIVE_INFINITY;
  for (const path of paths) {
    if (!path.length) continue;
    const step = Math.max(1, Math.floor(path.length / 250));
    for (let i = 0; i < path.length; i += step) {
      const point = path[i];
      const x = point?.[0];
      const y = point?.[1];
      if (typeof x !== "number" || typeof y !== "number") continue;
      const distance = haversineMiles(lat, lon, y, x);
      if (distance < min) min = distance;
    }
  }

  return Number.isFinite(min) ? min : null;
}

async function findLayerId(timeoutMs: number): Promise<number> {
  if (cachedLayerId != null) return cachedLayerId;

  const response = await fetchWithTimeout(
    `${CCCL_MAP_SERVER}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new CcclError(
      "The FDEP coastal construction control line service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new CcclError(
      "The FDEP coastal construction control line service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) => item.name.trim().toLowerCase() === CCCL_LAYER_NAME.toLowerCase(),
  );
  if (!layer) {
    throw new CcclError(
      `Could not find the "${CCCL_LAYER_NAME}" layer in the FDEP service directory.`,
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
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
    throw new CcclError(
      "The FDEP coastal construction control line service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new CcclError(
      "The FDEP coastal construction control line service returned an unexpected response.",
    );
  }
}

/**
 * Look up proximity to the FDEP Coastal Construction Control Line (CCCL).
 *
 * The CCCL is a jurisdictional polyline (landward limit of FDEP coastal
 * construction authority). This returns nearest-line distance within the
 * search radius; it does not determine seaward vs landward side.
 */
export async function lookupCccl(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<CcclResult> {
  const layerId = await findLayerId(timeoutMs);
  const url = new URL(`${CCCL_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("maxAllowableOffset", String(GEOMETRY_SIMPLIFY_OFFSET));
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new CcclError(
      data.error.message ??
        "The FDEP coastal construction control line service returned an error. Please try again later.",
    );
  }

  let nearestDistanceMiles: number | null = null;
  let county: string | null = null;
  let establishedYear: string | null = null;

  for (const feature of (data.features ?? []) as CcclFeature[]) {
    const distance = distanceToPathsMiles(lat, lon, feature.geometry?.paths);
    if (distance == null) continue;
    if (distance > SEARCH_RADIUS_MILES + 0.05) continue;

    const rounded = Math.round(distance * 1000) / 1000;
    if (nearestDistanceMiles == null || rounded < nearestDistanceMiles) {
      nearestDistanceMiles = rounded;
      county = clean(feature.attributes?.COUNTY);
      establishedYear = clean(feature.attributes?.YEAR);
    }
  }

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearCccl: nearestDistanceMiles != null,
    nearestDistanceMiles,
    county,
    establishedYear,
    source: "FDEP Coastal Construction Control Line",
    retrievedAt: new Date().toISOString(),
  };
}
