/** FGDL / ASCE 7-22 Risk Category II wind contour FeatureServer. */
import { appUserAgent } from "@/lib/http/user-agent";

export const WIND_DESIGN_FEATURE_SERVER =
  "https://services1.arcgis.com/ZWOoUZbtaYePLlPw/arcgis/rest/services/windzones_cat2_asce7_22_jun21/FeatureServer";

const CAT2_FEATURE_SERVER = WIND_DESIGN_FEATURE_SERVER;

const CENSUS_COORD_URL =
  "https://geocoding.geo.census.gov/geocoder/geographies/coordinates";

const DEFAULT_TIMEOUT_MS = 15_000;
const LAYER_NAME_PREFIX = "windzones_cat2";
const SEARCH_DELTAS_DEG = [0.15, 0.35, 0.6];

/** FBC §1620 High-Velocity Hurricane Zone statutory Risk Category II speeds. */
const HVHZ_RISK_CATEGORY_II_MPH: Record<string, number> = {
  "miami-dade": 175,
  broward: 170,
};

export class WindError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WindError";
  }
}

export type WindResult = {
  county: string | null;
  riskCategoryIIWindMph: number;
  inHighVelocityHurricaneZone: boolean;
  inWindBorneDebrisRegion: boolean;
  method: "fbc-hvhz" | "asce7-22-cat2-nearest-contour";
  source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)";
  retrievedAt: string;
};

type ContourFeature = {
  attributes?: { CONTOUR?: number | null; DESCRIPT?: string | null; SOURCE?: string | null };
  geometry?: { paths?: number[][][] };
};

let cachedLayerId: number | null = null;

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
      throw new WindError(
        "The wind design lookup timed out. Please try again in a moment.",
      );
    }
    throw new WindError(
      "We couldn't reach the Florida wind design data service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCounty(name: string | null | undefined): string | null {
  if (!name) return null;
  return name.replace(/\s+County$/i, "").trim();
}

function countyKey(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-");
}

function distanceToGeometry(lon: number, lat: number, feature: ContourFeature): number {
  const paths = feature.geometry?.paths ?? [];
  let best = Number.POSITIVE_INFINITY;
  for (const path of paths) {
    for (const point of path) {
      const x = point[0];
      const y = point[1];
      if (x == null || y == null) continue;
      const d = (x - lon) ** 2 + (y - lat) ** 2;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

/**
 * Discover the Cat II wind contour layer ID from the FeatureServer directory.
 */
export async function findCat2WindLayerId(
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<number> {
  if (cachedLayerId != null) return cachedLayerId;

  const response = await fetchWithTimeout(
    `${CAT2_FEATURE_SERVER}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new WindError(
      "The Florida wind design data service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new WindError(
      "The Florida wind design data service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find((item) =>
    item.name.trim().toLowerCase().startsWith(LAYER_NAME_PREFIX),
  );
  if (!layer) {
    throw new WindError(
      "Could not find the ASCE 7-22 Risk Category II wind contour layer.",
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
}

async function lookupCountyName(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<string | null> {
  const url = new URL(CENSUS_COORD_URL);
  url.searchParams.set("x", String(lon));
  url.searchParams.set("y", String(lat));
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("vintage", "Current_Current");
  url.searchParams.set("format", "json");

  const response = await fetchWithTimeout(url.toString(), timeoutMs);
  if (!response.ok) return null;

  try {
    const data = (await response.json()) as {
      result?: {
        geographies?: {
          Counties?: Array<{ NAME?: string; BASENAME?: string }>;
        };
      };
    };
    const county = data.result?.geographies?.Counties?.[0];
    return normalizeCounty(county?.NAME ?? county?.BASENAME ?? null);
  } catch {
    return null;
  }
}

async function nearestCat2ContourMph(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<number> {
  const layerId = await findCat2WindLayerId(timeoutMs);

  for (const delta of SEARCH_DELTAS_DEG) {
    const geometry = JSON.stringify({
      xmin: lon - delta,
      ymin: lat - delta,
      xmax: lon + delta,
      ymax: lat + delta,
      spatialReference: { wkid: 4326 },
    });

    const url = new URL(`${CAT2_FEATURE_SERVER}/${layerId}/query`);
    url.searchParams.set("geometry", geometry);
    url.searchParams.set("geometryType", "esriGeometryEnvelope");
    url.searchParams.set("inSR", "4326");
    url.searchParams.set("outSR", "4326");
    url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
    url.searchParams.set("outFields", "CONTOUR,DESCRIPT,SOURCE");
    url.searchParams.set("returnGeometry", "true");
    url.searchParams.set("f", "json");

    const response = await fetchWithTimeout(url.toString(), timeoutMs);
    if (!response.ok) {
      throw new WindError(
        "The Florida wind design data service returned an error. Please try again later.",
      );
    }

    let data: {
      error?: { message?: string };
      features?: ContourFeature[];
    };
    try {
      data = await response.json();
    } catch {
      throw new WindError(
        "The Florida wind design data service returned an unexpected response.",
      );
    }

    if (data.error) {
      throw new WindError(
        data.error.message ??
          "The Florida wind design data service returned an error. Please try again later.",
      );
    }

    const features = (data.features ?? []).filter(
      (f) => typeof f.attributes?.CONTOUR === "number",
    );
    if (features.length === 0) continue;

    features.sort(
      (a, b) => distanceToGeometry(lon, lat, a) - distanceToGeometry(lon, lat, b),
    );
    const nearest = features[0]?.attributes?.CONTOUR;
    if (typeof nearest === "number") return nearest;
  }

  throw new WindError(
    "No ASCE 7-22 Risk Category II wind contour was found near this location.",
  );
}

/**
 * Look up Florida Building Code / ASCE 7-22 Risk Category II wind design context.
 * HVHZ counties use statutory speeds; elsewhere uses nearest Cat II contour.
 * Wind-borne debris: HVHZ or Vult >= 140 mph (FBC; coastal 130 mph rule needs local shoreline).
 */
export async function lookupWindDesign(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<WindResult> {
  const county = await lookupCountyName(lat, lon, timeoutMs);
  const retrievedAt = new Date().toISOString();

  if (county) {
    const hvhzMph = HVHZ_RISK_CATEGORY_II_MPH[countyKey(county)];
    if (hvhzMph != null) {
      return {
        county,
        riskCategoryIIWindMph: hvhzMph,
        inHighVelocityHurricaneZone: true,
        inWindBorneDebrisRegion: true,
        method: "fbc-hvhz",
        source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
        retrievedAt,
      };
    }
  }

  const riskCategoryIIWindMph = await nearestCat2ContourMph(lat, lon, timeoutMs);

  return {
    county,
    riskCategoryIIWindMph,
    inHighVelocityHurricaneZone: false,
    inWindBorneDebrisRegion: riskCategoryIIWindMph >= 140,
    method: "asce7-22-cat2-nearest-contour",
    source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
    retrievedAt,
  };
}
