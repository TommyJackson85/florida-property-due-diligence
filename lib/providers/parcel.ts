/**
 * Condo-screening parcel provider.
 * Florida DOR Statewide Cadastral only — no owner names returned.
 */

import {
  esriPolygonToGeoJson,
  type EsriGeometry,
  type MapPolygonGeoJson,
} from "@/lib/map/esri-geojson";
import { appUserAgent } from "@/lib/http/user-agent";

const CADASTRAL_FEATURE_SERVER =
  "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const LAYER_NAME = "CADASTRAL_DOR";
const OFFSET_DELTA_DEG = 0.0002;
const OFFSETS: Array<[number, number]> = [
  [0, 0],
  [0, -OFFSET_DELTA_DEG],
  [0, OFFSET_DELTA_DEG],
  [OFFSET_DELTA_DEG, 0],
  [-OFFSET_DELTA_DEG, 0],
];

const SOURCE_NAME = "Florida DOR Statewide Cadastral";
const SOURCE_URL =
  "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer";

/** Subset of Florida DOR property use codes (DOR_UC). */
const DOR_USE_LABELS: Record<string, { label: string; isCondo: boolean }> = {
  "001": { label: "Single-family residential", isCondo: false },
  "002": { label: "Mobile home", isCondo: false },
  "003": { label: "Multi-family (10+ units)", isCondo: false },
  "004": { label: "Condominium", isCondo: true },
  "005": { label: "Cooperatives", isCondo: false },
  "006": { label: "Retirement homes", isCondo: false },
  "007": { label: "Miscellaneous residential", isCondo: false },
  "008": { label: "Multi-family (fewer than 10 units)", isCondo: false },
  "010": { label: "Vacant commercial", isCondo: false },
  "011": { label: "Stores, one story", isCondo: false },
  "012": { label: "Mixed use — store and office / residential", isCondo: false },
  "017": { label: "Office, one story", isCondo: false },
  "018": { label: "Office, multi-story", isCondo: false },
  "019": { label: "Professional service building", isCondo: false },
  "028": { label: "Parking lot / mobile home park", isCondo: false },
  "048": { label: "Warehouse / distribution", isCondo: false },
  "070": { label: "Vacant institutional", isCondo: false },
  "071": { label: "Churches", isCondo: false },
  "072": { label: "Private schools / colleges", isCondo: false },
  "073": { label: "Hospitals / privately owned", isCondo: false },
  "075": { label: "Orphanages / non-profit / homes for the aged", isCondo: false },
  "076": { label: "Mortuaries / cemeteries", isCondo: false },
  "077": { label: "Clubs / lodges / union halls", isCondo: false },
  "078": { label: "Sanitariums / convalescent / rest homes", isCondo: false },
  "079": { label: "Cultural organizations", isCondo: false },
  "080": { label: "Vacant government", isCondo: false },
  "083": { label: "Public county schools", isCondo: false },
  "086": { label: "Counties — other", isCondo: false },
  "087": { label: "State — other", isCondo: false },
  "088": { label: "Federal — other", isCondo: false },
  "089": { label: "Municipal — other", isCondo: false },
  "090": { label: "Leasehold interests", isCondo: false },
  "091": { label: "Utilities", isCondo: false },
  "099": { label: "Acreage not zoned agricultural", isCondo: false },
};

const OUT_FIELDS = [
  "PARCEL_ID",
  "PARCELNO",
  "PHY_ADDR1",
  "PHY_CITY",
  "CO_NO",
  "DOR_UC",
  "ACT_YR_BLT",
  "EFF_YR_BLT",
  "JV",
  "SALE_PRC1",
  "SALE_YR1",
  "SALE_MO1",
  "LND_SQFOOT",
].join(",");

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

export class ParcelProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ParcelProviderError";
  }
}

export type ParcelBuildingFacts = {
  parcelId: string;
  physicalAddress: string | null;
  city: string | null;
  county: string | null;
  /** Actual year built from DOR when present. */
  yearBuilt: number | null;
  /** Effective year built when present (not used as a substitute story count). */
  effectiveYearBuilt: number | null;
  /**
   * Habitable story count when published (statewide cadastral currently has
   * no stories field — usually null; SIRS / resolveStories may fill the Finding).
   */
  stories: number | null;
  dorUseCode: string | null;
  dorUseLabel: string | null;
  /** true/false when code is in the local map; null when unmapped or missing. */
  isCondo: boolean | null;
  assessedValue: number | null;
  lastSalePrice: number | null;
  lastSaleYear: number | null;
  lastSaleMonth: number | null;
  landSqFt: number | null;
  source: typeof SOURCE_NAME;
  sourceUrl: typeof SOURCE_URL;
  retrievedAt: string;
};

type ParcelAttributes = {
  PARCEL_ID?: string | null;
  PARCELNO?: string | null;
  PHY_ADDR1?: string | null;
  PHY_CITY?: string | null;
  CO_NO?: number | null;
  DOR_UC?: string | number | null;
  ACT_YR_BLT?: number | null;
  EFF_YR_BLT?: number | null;
  JV?: number | null;
  SALE_PRC1?: number | null;
  SALE_YR1?: number | null;
  SALE_MO1?: string | number | null;
  LND_SQFOOT?: number | null;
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
      throw new ParcelProviderError(
        "The parcel lookup timed out. Please try again in a moment.",
      );
    }
    throw new ParcelProviderError(
      "We couldn't reach the Florida parcel service. Please try again later.",
    );
  } finally {
    clearTimeout(timer);
  }
}

function clean(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeUseCode(raw: string | number | null | undefined): string | null {
  const text = clean(raw);
  if (!text) return null;
  const digits = text.replace(/\D/g, "");
  if (!digits) return text;
  return digits.padStart(3, "0").slice(-3);
}

function positiveInt(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const n = Math.trunc(value);
  return n > 0 ? n : null;
}

function positiveNumber(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value > 0 ? value : null;
}

function parseMonth(value: string | number | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const n = Math.trunc(value);
    return n >= 1 && n <= 12 ? n : null;
  }
  const text = clean(value);
  if (!text) return null;
  const n = Number.parseInt(text, 10);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? n : null;
}

function isUsableParcel(attrs: ParcelAttributes): boolean {
  const id = clean(attrs.PARCEL_ID) || clean(attrs.PARCELNO);
  if (!id) return false;
  return Boolean(
    clean(attrs.PHY_ADDR1) ||
      (typeof attrs.CO_NO === "number" && attrs.CO_NO > 0) ||
      clean(attrs.DOR_UC),
  );
}

function scoreParcel(attrs: ParcelAttributes): number {
  let score = 0;
  if (clean(attrs.PARCEL_ID) || clean(attrs.PARCELNO)) score += 10;
  if (clean(attrs.PHY_ADDR1)) score += 5;
  if (typeof attrs.CO_NO === "number" && attrs.CO_NO > 0) score += 2;
  if (positiveInt(attrs.ACT_YR_BLT)) score += 3;
  if (positiveNumber(attrs.JV)) score += 2;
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

function toFacts(attrs: ParcelAttributes): ParcelBuildingFacts {
  const parcelId = clean(attrs.PARCEL_ID) ?? clean(attrs.PARCELNO);
  if (!parcelId) {
    throw new ParcelProviderError(
      "No parcel identifier was found for this location.",
    );
  }

  const countyNo =
    typeof attrs.CO_NO === "number" && attrs.CO_NO > 0
      ? Math.trunc(attrs.CO_NO)
      : null;

  const dorUseCode = normalizeUseCode(attrs.DOR_UC);
  const mapped = dorUseCode ? DOR_USE_LABELS[dorUseCode] : undefined;

  return {
    parcelId,
    physicalAddress: clean(attrs.PHY_ADDR1),
    city: clean(attrs.PHY_CITY),
    county:
      countyNo != null
        ? (DOR_COUNTY_NAMES[countyNo] ?? `DOR county ${countyNo}`)
        : null,
    yearBuilt: positiveInt(attrs.ACT_YR_BLT),
    effectiveYearBuilt: positiveInt(attrs.EFF_YR_BLT),
    stories: null,
    dorUseCode,
    dorUseLabel: mapped?.label ?? null,
    isCondo: mapped?.isCondo ?? null,
    assessedValue: positiveNumber(attrs.JV),
    lastSalePrice: positiveNumber(attrs.SALE_PRC1),
    lastSaleYear: positiveInt(attrs.SALE_YR1),
    lastSaleMonth: parseMonth(attrs.SALE_MO1),
    landSqFt: positiveNumber(attrs.LND_SQFOOT),
    source: SOURCE_NAME,
    sourceUrl: SOURCE_URL,
    retrievedAt: new Date().toISOString(),
  };
}

async function findCadastralLayerId(timeoutMs: number): Promise<number> {
  if (cachedLayerId != null) return cachedLayerId;

  const response = await fetchWithTimeout(
    `${CADASTRAL_FEATURE_SERVER}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new ParcelProviderError(
      "The Florida parcel service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new ParcelProviderError(
      "The Florida parcel service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) => item.name.trim().toLowerCase() === LAYER_NAME.toLowerCase(),
  );
  if (!layer) {
    throw new ParcelProviderError(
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
  options: { returnGeometry?: boolean } = {},
): Promise<
  Array<{ attributes?: ParcelAttributes; geometry?: EsriGeometry }>
> {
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
  url.searchParams.set(
    "returnGeometry",
    options.returnGeometry ? "true" : "false",
  );
  // Cadastral polygons are Z/M-enabled; strip them or the query often 400s.
  if (options.returnGeometry) {
    url.searchParams.set("returnZ", "false");
    url.searchParams.set("returnM", "false");
  }
  url.searchParams.set("f", "json");

  const response = await fetchWithTimeout(url.toString(), timeoutMs);
  if (!response.ok) {
    throw new ParcelProviderError(
      "The Florida parcel service returned an error. Please try again later.",
    );
  }

  let data: {
    error?: { message?: string };
    features?: Array<{ attributes?: ParcelAttributes; geometry?: EsriGeometry }>;
  };
  try {
    data = await response.json();
  } catch {
    throw new ParcelProviderError(
      "The Florida parcel service returned an unexpected response.",
    );
  }

  if (data.error) {
    throw new ParcelProviderError(
      data.error.message ??
        "The Florida parcel service returned an error. Please try again later.",
    );
  }

  return data.features ?? [];
}

/**
 * Look up building/parcel facts for condo screening.
 * Does not return owner names.
 */
export async function lookupParcelBuildingFacts(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ParcelBuildingFacts> {
  const layerId = await findCadastralLayerId(timeoutMs);

  for (const [dx, dy] of OFFSETS) {
    const features = await queryPoint(layerId, lat + dy, lon + dx, timeoutMs);
    const attrs = pickBestParcel(features);
    if (attrs) return toFacts(attrs);
  }

  throw new ParcelProviderError(
    "No Florida parcel record was found for this location.",
  );
}

/**
 * Soft map helper: intersecting DOR cadastral parcel polygon as GeoJSON.
 * Never throws — returns null on any failure (report map is best-effort).
 */
export async function lookupParcelPolygon(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<MapPolygonGeoJson | null> {
  try {
    const layerId = await findCadastralLayerId(timeoutMs);
    for (const [dx, dy] of OFFSETS) {
      const features = await queryPoint(
        layerId,
        lat + dy,
        lon + dx,
        timeoutMs,
        { returnGeometry: true },
      );
      const usable = features.filter(
        (f) => f.attributes && isUsableParcel(f.attributes),
      );
      usable.sort(
        (a, b) =>
          scoreParcel(b.attributes!) - scoreParcel(a.attributes!),
      );
      const best = usable[0];
      if (!best) continue;
      const geo = esriPolygonToGeoJson(best.geometry);
      if (geo) return geo;
    }
    return null;
  } catch {
    return null;
  }
}
