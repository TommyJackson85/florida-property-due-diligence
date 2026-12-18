import { appUserAgent } from "@/lib/http/user-agent";

const LANDUSE_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/STATEWIDE_LU_2004_2013/MapServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const LANDUSE_LAYER_NAME = "Statewide Land Use Land Cover";

const OUT_FIELDS = [
  "LANDUSE_CODE",
  "LANDUSE_DESCRIPTION",
  "LEVEL1_LANDUSE_CODE",
  "LEVEL1_LANDUSE_DESCRIPTION",
  "LEVEL2_LANDUSE_CODE",
  "LEVEL2_LANDUSE_DESCRIPTION",
  "LANDCOVER_CODE",
  "LANDCOVER_DESCRIPTION",
  "WATER_MANAGEMENT_DISTRICT",
  "LANDUSE_YEAR",
].join(",");

const WMD_LABELS: Record<string, string> = {
  NW: "Northwest Florida Water Management District",
  SF: "South Florida Water Management District",
  SJ: "St. Johns River Water Management District",
  SR: "Suwannee River Water Management District",
  SW: "Southwest Florida Water Management District",
};

export class LandUseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LandUseError";
  }
}

export type LandUseResult = {
  fluccsCode: string | null;
  description: string | null;
  level1Code: string | null;
  level1Description: string | null;
  level2Code: string | null;
  level2Description: string | null;
  landCoverCode: string | null;
  landCoverDescription: string | null;
  waterManagementDistrict: string | null;
  landUseYear: string | null;
  source: "FDEP Statewide Land Use / Land Cover (FLUCCS)";
  retrievedAt: string;
};

type LandUseFeature = {
  attributes?: {
    LANDUSE_CODE?: string | number | null;
    LANDUSE_DESCRIPTION?: string | null;
    LEVEL1_LANDUSE_CODE?: string | number | null;
    LEVEL1_LANDUSE_DESCRIPTION?: string | null;
    LEVEL2_LANDUSE_CODE?: string | number | null;
    LEVEL2_LANDUSE_DESCRIPTION?: string | null;
    LANDCOVER_CODE?: string | number | null;
    LANDCOVER_DESCRIPTION?: string | null;
    WATER_MANAGEMENT_DISTRICT?: string | null;
    LANDUSE_YEAR?: string | null;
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
      throw new LandUseError(
        "The land use lookup timed out. Please try again in a moment.",
      );
    }
    throw new LandUseError(
      "We couldn't reach the FDEP land use data service. Please try again later.",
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

function asCode(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

/** Strip leading "1400: " style prefixes when present. */
function cleanDescription(value: string | null | undefined): string | null {
  const cleaned = clean(value);
  if (!cleaned) return null;
  return cleaned.replace(/^\d+\s*:\s*/, "").trim() || cleaned;
}

function formatWmd(code: string | null | undefined): string | null {
  const cleaned = clean(code);
  if (!cleaned) return null;
  return WMD_LABELS[cleaned.toUpperCase()] ?? cleaned;
}

async function findLayerId(timeoutMs: number): Promise<number> {
  if (cachedLayerId != null) return cachedLayerId;

  const response = await fetchWithTimeout(
    `${LANDUSE_MAP_SERVER}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new LandUseError(
      "The FDEP land use data service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new LandUseError(
      "The FDEP land use data service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) =>
      item.name.trim().toLowerCase() === LANDUSE_LAYER_NAME.toLowerCase(),
  );
  if (!layer) {
    throw new LandUseError(
      `Could not find the "${LANDUSE_LAYER_NAME}" layer in the FDEP service directory.`,
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
}

/**
 * Look up FDEP statewide FLUCCS land use / land cover at a point.
 * This is mapped land cover, not municipal zoning.
 */
export async function lookupLandUse(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<LandUseResult> {
  const layerId = await findLayerId(timeoutMs);
  const url = new URL(`${LANDUSE_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const response = await fetchWithTimeout(url.toString(), timeoutMs);
  if (!response.ok) {
    throw new LandUseError(
      "The FDEP land use data service returned an error. Please try again later.",
    );
  }

  let data: {
    error?: { message?: string };
    features?: LandUseFeature[];
  };
  try {
    data = await response.json();
  } catch {
    throw new LandUseError(
      "The FDEP land use data service returned an unexpected response.",
    );
  }

  if (data.error) {
    throw new LandUseError(
      data.error.message ??
        "The FDEP land use data service returned an error. Please try again later.",
    );
  }

  const attrs = data.features?.[0]?.attributes;
  if (!attrs) {
    throw new LandUseError(
      "No statewide land use / land cover record was found for this location.",
    );
  }

  return {
    fluccsCode: asCode(attrs.LANDUSE_CODE),
    description: cleanDescription(attrs.LANDUSE_DESCRIPTION),
    level1Code: asCode(attrs.LEVEL1_LANDUSE_CODE),
    level1Description: cleanDescription(attrs.LEVEL1_LANDUSE_DESCRIPTION),
    level2Code: asCode(attrs.LEVEL2_LANDUSE_CODE),
    level2Description: cleanDescription(attrs.LEVEL2_LANDUSE_DESCRIPTION),
    landCoverCode: asCode(attrs.LANDCOVER_CODE),
    landCoverDescription: cleanDescription(attrs.LANDCOVER_DESCRIPTION),
    waterManagementDistrict: formatWmd(attrs.WATER_MANAGEMENT_DISTRICT),
    landUseYear: clean(attrs.LANDUSE_YEAR),
    source: "FDEP Statewide Land Use / Land Cover (FLUCCS)",
    retrievedAt: new Date().toISOString(),
  };
}
