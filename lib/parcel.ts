const CADASTRAL_FEATURE_SERVER =
  "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer";

const DEFAULT_TIMEOUT_MS = 12_000;
const LAYER_NAME = "CADASTRAL_DOR";
/** ~20m offsets when a point lands on a blank/road shell parcel. */
const OFFSET_DELTA_DEG = 0.0002;
const OFFSETS: Array<[number, number]> = [
  [0, 0],
  [0, -OFFSET_DELTA_DEG],
  [0, OFFSET_DELTA_DEG],
  [OFFSET_DELTA_DEG, 0],
  [-OFFSET_DELTA_DEG, 0],
];

/** Florida DOR county numbers (CO_NO), alphabetical 11–77. */
const DOR_COUNTY_NAMES: Record<number, string> = {
  11: "Alachua",
  12: "Baker",
  13: "Bay",
  14: "Bradford",
  15: "Brevard",
  16: "Broward",
  17: "Calhoun",
  18: "Charlotte",
  19: "Citrus",
  20: "Clay",
  21: "Collier",
  22: "Columbia",
  23: "Miami-Dade",
  24: "DeSoto",
  25: "Dixie",
  26: "Duval",
  27: "Escambia",
  28: "Flagler",
  29: "Franklin",
  30: "Gadsden",
  31: "Gilchrist",
  32: "Glades",
  33: "Gulf",
  34: "Hamilton",
  35: "Hardee",
  36: "Hendry",
  37: "Hernando",
  38: "Highlands",
  39: "Hillsborough",
  40: "Holmes",
  41: "Indian River",
  42: "Jackson",
  43: "Jefferson",
  44: "Lafayette",
  45: "Lake",
  46: "Lee",
  47: "Leon",
  48: "Levy",
  49: "Liberty",
  50: "Madison",
  51: "Manatee",
  52: "Marion",
  53: "Martin",
  54: "Monroe",
  55: "Nassau",
  56: "Okaloosa",
  57: "Okeechobee",
  58: "Orange",
  59: "Osceola",
  60: "Palm Beach",
  61: "Pasco",
  62: "Pinellas",
  63: "Polk",
  64: "Putnam",
  65: "St. Johns",
  66: "St. Lucie",
  67: "Santa Rosa",
  68: "Sarasota",
  69: "Seminole",
  70: "Sumter",
  71: "Suwannee",
  72: "Taylor",
  73: "Union",
  74: "Volusia",
  75: "Wakulla",
  76: "Walton",
  77: "Washington",
};

const OUT_FIELDS = [
  "PARCEL_ID",
  "PARCELNO",
  "OWN_NAME",
  "PHY_ADDR1",
  "PHY_CITY",
  "CO_NO",
  "LND_SQFOOT",
  "DOR_UC",
].join(",");

export class ParcelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParcelError";
  }
}

export type ParcelResult = {
  parcelId: string;
  ownerName: string | null;
  physicalAddress: string | null;
  city: string | null;
  county: string | null;
  landSqFt: number | null;
  dorUseCode: string | null;
  source: "Florida DOR Statewide Cadastral";
  retrievedAt: string;
};

type ParcelAttributes = {
  PARCEL_ID?: string | null;
  PARCELNO?: string | null;
  OWN_NAME?: string | null;
  PHY_ADDR1?: string | null;
  PHY_CITY?: string | null;
  CO_NO?: number | null;
  LND_SQFOOT?: number | null;
  DOR_UC?: string | null;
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
      headers: { "User-Agent": "florida-property-due-diligence/0.1" },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ParcelError(
        "The parcel lookup timed out. Please try again in a moment.",
      );
    }
    throw new ParcelError(
      "We couldn't reach the Florida parcel service. Please try again later.",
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

function isUsableParcel(attrs: ParcelAttributes): boolean {
  const id = clean(attrs.PARCEL_ID) || clean(attrs.PARCELNO);
  if (!id) return false;

  // Reject blank attribute shells that sometimes sit on road centerlines.
  return Boolean(
    clean(attrs.OWN_NAME) ||
      clean(attrs.PHY_ADDR1) ||
      (typeof attrs.CO_NO === "number" && attrs.CO_NO > 0),
  );
}

function scoreParcel(attrs: ParcelAttributes): number {
  let score = 0;
  if (clean(attrs.PARCEL_ID) || clean(attrs.PARCELNO)) score += 10;
  if (clean(attrs.PHY_ADDR1)) score += 5;
  if (clean(attrs.OWN_NAME)) score += 3;
  if (typeof attrs.CO_NO === "number" && attrs.CO_NO > 0) score += 2;
  if (typeof attrs.LND_SQFOOT === "number" && attrs.LND_SQFOOT > 0) {
    score += Math.min(attrs.LND_SQFOOT / 100_000, 2);
  }
  return score;
}

function pickBestParcel(
  features: Array<{ attributes?: ParcelAttributes }>,
): ParcelAttributes | null {
  const usable = features
    .map((f) => f.attributes)
    .filter((attrs): attrs is ParcelAttributes =>
      Boolean(attrs && isUsableParcel(attrs)),
    );

  if (usable.length === 0) return null;

  usable.sort((a, b) => scoreParcel(b) - scoreParcel(a));
  return usable[0] ?? null;
}

function toResult(attrs: ParcelAttributes): ParcelResult {
  const parcelId = clean(attrs.PARCEL_ID) ?? clean(attrs.PARCELNO);

  if (!parcelId) {
    throw new ParcelError("No parcel identifier was found for this location.");
  }

  const countyNo =
    typeof attrs.CO_NO === "number" && attrs.CO_NO > 0
      ? Math.trunc(attrs.CO_NO)
      : null;

  return {
    parcelId,
    ownerName: clean(attrs.OWN_NAME),
    physicalAddress: clean(attrs.PHY_ADDR1),
    city: clean(attrs.PHY_CITY),
    county:
      countyNo != null
        ? (DOR_COUNTY_NAMES[countyNo] ?? `DOR county ${countyNo}`)
        : null,
    landSqFt:
      typeof attrs.LND_SQFOOT === "number" && attrs.LND_SQFOOT > 0
        ? attrs.LND_SQFOOT
        : null,
    dorUseCode: clean(attrs.DOR_UC),
    source: "Florida DOR Statewide Cadastral",
    retrievedAt: new Date().toISOString(),
  };
}

/**
 * Discover the cadastral layer ID from the FeatureServer directory
 * instead of hard-coding a layer index.
 */
export async function findCadastralLayerId(
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<number> {
  if (cachedLayerId != null) {
    return cachedLayerId;
  }

  const url = `${CADASTRAL_FEATURE_SERVER}?f=json`;

  let response: Response;
  try {
    response = await fetchWithTimeout(url, timeoutMs);
  } catch (error) {
    if (error instanceof ParcelError) throw error;
    throw new ParcelError(
      "We couldn't reach the Florida parcel service. Please try again later.",
    );
  }

  if (!response.ok) {
    throw new ParcelError(
      "The Florida parcel service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new ParcelError(
      "The Florida parcel service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) => item.name.trim().toLowerCase() === LAYER_NAME.toLowerCase(),
  );

  if (!layer) {
    throw new ParcelError(
      "Could not find the cadastral parcel layer in the Florida DOR service directory.",
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
}

async function queryPoint(
  layerId: number,
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<Array<{ attributes?: ParcelAttributes }>> {
  const geometry = JSON.stringify({
    x: lon,
    y: lat,
    spatialReference: { wkid: 4326 },
  });

  const url = new URL(`${CADASTRAL_FEATURE_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetchWithTimeout(url.toString(), timeoutMs);
    } catch (error) {
      lastError = error;
      if (
        error instanceof ParcelError &&
        error.message.includes("timed out") &&
        attempt === 0
      ) {
        continue;
      }
      if (error instanceof ParcelError) throw error;
      throw new ParcelError(
        "We couldn't reach the Florida parcel service. Please try again later.",
      );
    }

    if (!response.ok) {
      throw new ParcelError(
        "The Florida parcel service returned an error. Please try again later.",
      );
    }

    let data: {
      error?: { message?: string };
      features?: Array<{ attributes?: ParcelAttributes }>;
    };

    try {
      data = await response.json();
    } catch {
      throw new ParcelError(
        "The Florida parcel service returned an unexpected response.",
      );
    }

    if (data.error) {
      throw new ParcelError(
        data.error.message ??
          "The Florida parcel service returned an error. Please try again later.",
      );
    }

    return data.features ?? [];
  }

  if (lastError instanceof ParcelError) throw lastError;
  throw new ParcelError(
    "We couldn't reach the Florida parcel service. Please try again later.",
  );
}

/**
 * Look up Florida DOR statewide cadastral parcel data for a lat/lon.
 * Tries the point, then small nearby offsets when the hit is a blank shell.
 */
export async function lookupParcel(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ParcelResult> {
  const layerId = await findCadastralLayerId(timeoutMs);

  for (const [dx, dy] of OFFSETS) {
    const features = await queryPoint(layerId, lat + dy, lon + dx, timeoutMs);
    const attrs = pickBestParcel(features);
    if (attrs) {
      return toResult(attrs);
    }
  }

  throw new ParcelError(
    "No Florida parcel record was found for this location.",
  );
}
