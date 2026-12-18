import { appUserAgent } from "@/lib/http/user-agent";

const SLR_SERVICE_ROOT =
  "https://taurus.at.geoplan.ufl.edu/arcgis/rest/services/SLR";

const DEFAULT_TIMEOUT_MS = 15_000;
/** Common NOAA SLR Viewer screening increments (feet above MHHW). */
const SCENARIO_FEET = [1, 2, 3, 6] as const;

export class SlrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlrError";
  }
}

export type SlrScenarioResult = {
  feet: number;
  inundated: boolean;
  depthDescription: string | null;
};

export type SlrResult = {
  scenarios: SlrScenarioResult[];
  inundatedByFeet: number | null;
  lowestInundationFeet: number | null;
  lowestInundationDepth: string | null;
  source: "NOAA Sea Level Rise (UF GeoPlan / FGDL 2022)";
  retrievedAt: string;
};

type IdentifyResponse = {
  error?: { message?: string };
  results?: Array<{
    layerName?: string;
    value?: string | number | null;
    attributes?: Record<string, string | number | null>;
  }>;
};

type DirectoryResponse = {
  layers?: Array<{ id: number; name: string; type?: string }>;
};

const cachedDepthLayerIds = new Map<number, number>();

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
      throw new SlrError(
        "The sea level rise lookup timed out. Please try again in a moment.",
      );
    }
    throw new SlrError(
      "We couldn't reach the NOAA sea level rise data service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function serviceUrlForFeet(feet: number): string {
  const label = Number.isInteger(feet)
    ? `${feet}_0`
    : String(feet).replace(".", "_");
  return `${SLR_SERVICE_ROOT}/NOAA_2022_${label}FT/MapServer`;
}

function clean(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function isInundated(description: string | null): boolean {
  if (!description) return false;
  return !/no\s+flooding/i.test(description);
}

async function findFloodDepthLayerId(
  feet: number,
  timeoutMs: number,
): Promise<number> {
  const cached = cachedDepthLayerIds.get(feet);
  if (cached != null) return cached;

  const response = await fetchWithTimeout(
    `${serviceUrlForFeet(feet)}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new SlrError(
      "The NOAA sea level rise data service returned an error. Please try again later.",
    );
  }

  let data: DirectoryResponse;
  try {
    data = await response.json();
  } catch {
    throw new SlrError(
      "The NOAA sea level rise data service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find((item) =>
    item.name.toLowerCase().includes("flood depth"),
  );
  if (!layer) {
    throw new SlrError(
      `Could not find the Flood Depth layer for the ${feet} ft sea level rise scenario.`,
    );
  }

  cachedDepthLayerIds.set(feet, layer.id);
  return layer.id;
}

async function identifyScenario(
  lat: number,
  lon: number,
  feet: number,
  timeoutMs: number,
): Promise<SlrScenarioResult> {
  const layerId = await findFloodDepthLayerId(feet, timeoutMs);
  const pad = 0.02;
  const url = new URL(`${serviceUrlForFeet(feet)}/identify`);
  url.searchParams.set("f", "json");
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("sr", "4326");
  url.searchParams.set("layers", `all:${layerId}`);
  url.searchParams.set("tolerance", "2");
  url.searchParams.set(
    "mapExtent",
    `${lon - pad},${lat - pad},${lon + pad},${lat + pad}`,
  );
  url.searchParams.set("imageDisplay", "512,512,96");
  url.searchParams.set("returnGeometry", "false");

  const response = await fetchWithTimeout(url.toString(), timeoutMs);
  if (!response.ok) {
    throw new SlrError(
      "The NOAA sea level rise data service returned an error. Please try again later.",
    );
  }

  let data: IdentifyResponse;
  try {
    data = await response.json();
  } catch {
    throw new SlrError(
      "The NOAA sea level rise data service returned an unexpected response.",
    );
  }

  if (data.error) {
    throw new SlrError(
      data.error.message ??
        "The NOAA sea level rise data service returned an error. Please try again later.",
    );
  }

  const attrs = data.results?.[0]?.attributes ?? {};
  const depthDescription =
    clean(attrs["Raster.DESCRIPT"]) ??
    clean(attrs["DESCRIPT"]) ??
    clean(data.results?.[0]?.value);

  return {
    feet,
    inundated: isInundated(depthDescription),
    depthDescription,
  };
}

/**
 * Look up NOAA sea level rise inundation scenarios at a point (feet above MHHW).
 * Uses UF GeoPlan-hosted NOAA 2022 Flood Depth rasters.
 */
export async function lookupSeaLevelRise(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<SlrResult> {
  const scenarios = await Promise.all(
    SCENARIO_FEET.map((feet) => identifyScenario(lat, lon, feet, timeoutMs)),
  );

  const firstHit = scenarios.find((scenario) => scenario.inundated) ?? null;

  return {
    scenarios,
    inundatedByFeet: firstHit?.feet ?? null,
    lowestInundationFeet: firstHit?.feet ?? null,
    lowestInundationDepth: firstHit?.depthDescription ?? null,
    source: "NOAA Sea Level Rise (UF GeoPlan / FGDL 2022)",
    retrievedAt: new Date().toISOString(),
  };
}
