import { appUserAgent } from "@/lib/http/user-agent";

const AQUIFER_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/AQUIFER/MapServer";

const PESTICIDE_SURFICIAL_LAYER_ID = 0;
const PESTICIDE_INTERMEDIATE_LAYER_ID = 1;
const PESTICIDE_FLORIDAN_LAYER_ID = 2;
const SURFICIAL_LAYER_ID = 3;
const INTERMEDIATE_LAYER_ID = 4;
const FLORIDAN_LAYER_ID = 5;

const DEFAULT_TIMEOUT_MS = 25_000;

const OUT_FIELDS = [
  "SETTING",
  "INDEX_X",
  "DW",
  "NR",
  "AM",
  "SM",
  "T",
  "IV",
  "HC",
].join(",");

export class AquiferError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AquiferError";
  }
}

export type DrasticRating = {
  aquifer: "Surficial" | "Intermediate" | "Floridan";
  variant: "general" | "pesticide";
  index: number | null;
  vulnerability: string | null;
  setting: string | null;
  depthToWater: number | null;
  netRecharge: number | null;
  aquiferMedia: number | null;
  soilMedia: number | null;
  topography: number | null;
  impactVadose: number | null;
  hydraulicConductivity: number | null;
};

export type AquiferResult = {
  surficial: DrasticRating | null;
  pesticideSurficial: DrasticRating | null;
  intermediate: DrasticRating | null;
  pesticideIntermediate: DrasticRating | null;
  floridan: DrasticRating | null;
  pesticideFloridan: DrasticRating | null;
  highestIndex: number | null;
  highestVulnerability: string | null;
  source: "FDEP Aquifer DRASTIC";
  retrievedAt: string;
};

type DrasticFeature = {
  attributes?: {
    SETTING?: string | null;
    INDEX_X?: number | null;
    DW?: number | null;
    NR?: number | null;
    AM?: number | null;
    SM?: number | null;
    T?: number | null;
    IV?: number | null;
    HC?: number | null;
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
      throw new AquiferError(
        "The aquifer DRASTIC lookup timed out. Please try again in a moment.",
      );
    }
    throw new AquiferError(
      "We couldn't reach the FDEP aquifer DRASTIC service. Please try again later.",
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

function asScore(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Map DRASTIC INDEX_X to a plain-language vulnerability band.
 * Higher index = more vulnerable to contamination.
 */
export function drasticVulnerability(index: number | null): string | null {
  if (index == null) return null;
  if (index >= 180) return "Very high";
  if (index >= 140) return "High";
  if (index >= 100) return "Moderate";
  if (index >= 80) return "Low-moderate";
  return "Low";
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
    throw new AquiferError(
      "The FDEP aquifer DRASTIC service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new AquiferError(
      "The FDEP aquifer DRASTIC service returned an unexpected response.",
    );
  }
}

async function lookupDrasticAtPoint(
  lat: number,
  lon: number,
  layerId: number,
  aquifer: DrasticRating["aquifer"],
  variant: DrasticRating["variant"],
  timeoutMs: number,
): Promise<DrasticRating | null> {
  const url = new URL(`${AQUIFER_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new AquiferError(
      data.error.message ??
        "The FDEP aquifer DRASTIC service returned an error. Please try again later.",
    );
  }

  const feature = (data.features?.[0] ?? null) as DrasticFeature | null;
  if (!feature) return null;

  const index = asScore(feature.attributes?.INDEX_X);
  return {
    aquifer,
    variant,
    index,
    vulnerability: drasticVulnerability(index),
    setting: clean(feature.attributes?.SETTING),
    depthToWater: asScore(feature.attributes?.DW),
    netRecharge: asScore(feature.attributes?.NR),
    aquiferMedia: asScore(feature.attributes?.AM),
    soilMedia: asScore(feature.attributes?.SM),
    topography: asScore(feature.attributes?.T),
    impactVadose: asScore(feature.attributes?.IV),
    hydraulicConductivity: asScore(feature.attributes?.HC),
  };
}

async function lookupDrasticSettled(
  lat: number,
  lon: number,
  layerId: number,
  aquifer: DrasticRating["aquifer"],
  variant: DrasticRating["variant"],
  timeoutMs: number,
): Promise<{ rating: DrasticRating | null; error: unknown | null }> {
  try {
    return {
      rating: await lookupDrasticAtPoint(
        lat,
        lon,
        layerId,
        aquifer,
        variant,
        timeoutMs,
      ),
      error: null,
    };
  } catch (error) {
    return { rating: null, error };
  }
}

/**
 * Look up FDEP DRASTIC groundwater vulnerability ratings at a point for
 * surficial, intermediate, and Floridan aquifers (general + pesticide).
 */
export async function lookupAquifer(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<AquiferResult> {
  const settled = await Promise.all([
    lookupDrasticSettled(
      lat,
      lon,
      SURFICIAL_LAYER_ID,
      "Surficial",
      "general",
      timeoutMs,
    ),
    lookupDrasticSettled(
      lat,
      lon,
      PESTICIDE_SURFICIAL_LAYER_ID,
      "Surficial",
      "pesticide",
      timeoutMs,
    ),
    lookupDrasticSettled(
      lat,
      lon,
      INTERMEDIATE_LAYER_ID,
      "Intermediate",
      "general",
      timeoutMs,
    ),
    lookupDrasticSettled(
      lat,
      lon,
      PESTICIDE_INTERMEDIATE_LAYER_ID,
      "Intermediate",
      "pesticide",
      timeoutMs,
    ),
    lookupDrasticSettled(
      lat,
      lon,
      FLORIDAN_LAYER_ID,
      "Floridan",
      "general",
      timeoutMs,
    ),
    lookupDrasticSettled(
      lat,
      lon,
      PESTICIDE_FLORIDAN_LAYER_ID,
      "Floridan",
      "pesticide",
      timeoutMs,
    ),
  ]);

  const [
    surficial,
    pesticideSurficial,
    intermediate,
    pesticideIntermediate,
    floridan,
    pesticideFloridan,
  ] = settled.map((item) => item.rating);

  const ratings = [
    surficial,
    pesticideSurficial,
    intermediate,
    pesticideIntermediate,
    floridan,
    pesticideFloridan,
  ].filter((rating): rating is DrasticRating => rating != null);

  if (ratings.length === 0) {
    const firstError = settled.find((item) => item.error)?.error;
    if (firstError instanceof AquiferError) throw firstError;
    throw new AquiferError(
      "We couldn't reach the FDEP aquifer DRASTIC service. Please try again later.",
    );
  }

  let highest: DrasticRating | null = null;
  for (const rating of ratings) {
    if (rating.index == null) continue;
    if (highest?.index == null || rating.index > highest.index) {
      highest = rating;
    }
  }

  return {
    surficial,
    pesticideSurficial,
    intermediate,
    pesticideIntermediate,
    floridan,
    pesticideFloridan,
    highestIndex: highest?.index ?? null,
    highestVulnerability: highest?.vulnerability ?? null,
    source: "FDEP Aquifer DRASTIC",
    retrievedAt: new Date().toISOString(),
  };
}
