const NFHL_MAP_SERVER =
  "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer";

const DEFAULT_TIMEOUT_MS = 12_000;
const FLOOD_ZONE_LAYER_NAME = "Flood Hazard Zones";

export class FemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FemaError";
  }
}

export type FloodHazardResult = {
  floodZone: string;
  inSpecialFloodHazardArea: boolean;
  source: "FEMA National Flood Hazard Layer";
  retrievedAt: string;
};

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new FemaError(
        "The flood hazard lookup timed out. Please try again in a moment.",
      );
    }
    throw new FemaError(
      "We couldn't reach the FEMA flood hazard service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Discover the Flood Hazard Zones layer ID from the NFHL MapServer directory
 * instead of hard-coding a layer index.
 */
export async function findFloodHazardZonesLayerId(
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<number> {
  const url = `${NFHL_MAP_SERVER}?f=json`;

  let response: Response;
  try {
    response = await fetchWithTimeout(url, timeoutMs);
  } catch (error) {
    if (error instanceof FemaError) throw error;
    throw new FemaError(
      "We couldn't reach the FEMA flood hazard service. Please try again later.",
    );
  }

  if (!response.ok) {
    throw new FemaError(
      "The FEMA flood hazard service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new FemaError(
      "The FEMA flood hazard service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) =>
      item.name.trim().toLowerCase() === FLOOD_ZONE_LAYER_NAME.toLowerCase(),
  );

  if (!layer) {
    throw new FemaError(
      "Could not find the Flood Hazard Zones layer in the FEMA NFHL service directory.",
    );
  }

  return layer.id;
}

/**
 * Point-in-polygon query against FEMA NFHL Flood Hazard Zones.
 */
export async function lookupFloodHazard(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<FloodHazardResult> {
  const layerId = await findFloodHazardZonesLayerId(timeoutMs);

  const url = new URL(`${NFHL_MAP_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", "FLD_ZONE,SFHA_TF");
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  let response: Response;
  try {
    response = await fetchWithTimeout(url.toString(), timeoutMs);
  } catch (error) {
    if (error instanceof FemaError) throw error;
    throw new FemaError(
      "We couldn't reach the FEMA flood hazard service. Please try again later.",
    );
  }

  if (!response.ok) {
    throw new FemaError(
      "The FEMA flood hazard service returned an error. Please try again later.",
    );
  }

  let data: {
    error?: { message?: string };
    features?: Array<{
      attributes?: { FLD_ZONE?: string | null; SFHA_TF?: string | null };
    }>;
  };

  try {
    data = await response.json();
  } catch {
    throw new FemaError(
      "The FEMA flood hazard service returned an unexpected response.",
    );
  }

  if (data.error) {
    throw new FemaError(
      data.error.message ??
        "The FEMA flood hazard service returned an error. Please try again later.",
    );
  }

  const feature = data.features?.[0];
  if (!feature?.attributes) {
    throw new FemaError(
      "No flood hazard zone data was found for this location.",
    );
  }

  const floodZone = feature.attributes.FLD_ZONE?.trim();
  if (!floodZone) {
    throw new FemaError(
      "No flood hazard zone data was found for this location.",
    );
  }

  const sfha = (feature.attributes.SFHA_TF ?? "").trim().toUpperCase();
  const inSpecialFloodHazardArea =
    sfha === "T" || sfha === "TRUE" || sfha === "Y";

  return {
    floodZone,
    inSpecialFloodHazardArea,
    source: "FEMA National Flood Hazard Layer",
    retrievedAt: new Date().toISOString(),
  };
}
