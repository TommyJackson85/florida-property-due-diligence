import { appUserAgent } from "@/lib/http/user-agent";

const SURGE_FEATURE_SERVER =
  "https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Storm_Surge_Zones_FeatureLayer/FeatureServer";

const DEFAULT_TIMEOUT_MS = 15_000;
const SURGE_LAYER_NAME = "Storm Surge Zones";

const OUT_FIELDS = ["COUNTY", "CAT", "COUNTY_SSZ", "REGION"].join(",");

export class SurgeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SurgeError";
  }
}

export type SurgeResult = {
  inStormSurgeZone: boolean;
  category: string | null;
  categoryLabel: string | null;
  county: string | null;
  region: string | null;
  countyZoneId: string | null;
  source: "FDEM / RPC Storm Surge Zones (SLOSH MOM)";
  retrievedAt: string;
};

type SurgeFeature = {
  attributes?: {
    COUNTY?: string | null;
    CAT?: string | null;
    COUNTY_SSZ?: string | null;
    REGION?: string | null;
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
      throw new SurgeError(
        "The storm surge lookup timed out. Please try again in a moment.",
      );
    }
    throw new SurgeError(
      "We couldn't reach the FDEM storm surge zone service. Please try again later.",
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

function titleCaseCounty(value: string): string {
  return value
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => {
      if (part === "dade") return "Dade";
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("-")
    .replace("Miami-Dade", "Miami-Dade");
}

function formatCounty(value: string | null | undefined): string | null {
  const cleaned = clean(value);
  if (!cleaned) return null;
  if (cleaned.toUpperCase() === "MIAMI-DADE" || cleaned.toUpperCase() === "MIAMI DADE") {
    return "Miami-Dade";
  }
  return titleCaseCounty(cleaned);
}

/**
 * Category bands are mutually exclusive MOM inundation zones:
 * Cat 1 = inundated in a Category 1 MOM (most frequently inundated),
 * Cat 5 = inundated only in a Category 5 MOM.
 */
function formatCategoryLabel(cat: string | null): string | null {
  if (!cat) return null;
  const normalized = cat.trim().toUpperCase();
  if (/^[1-5]$/.test(normalized)) {
    return `Category ${normalized} (SLOSH MOM)`;
  }
  if (normalized === "T") {
    return "Tropical storm / special surge zone (SLOSH MOM)";
  }
  return cat;
}

async function findLayerId(timeoutMs: number): Promise<number> {
  if (cachedLayerId != null) return cachedLayerId;

  const response = await fetchWithTimeout(
    `${SURGE_FEATURE_SERVER}?f=json`,
    timeoutMs,
  );
  if (!response.ok) {
    throw new SurgeError(
      "The FDEM storm surge zone service returned an error. Please try again later.",
    );
  }

  let data: { layers?: Array<{ id: number; name: string }> };
  try {
    data = await response.json();
  } catch {
    throw new SurgeError(
      "The FDEM storm surge zone service returned an unexpected response.",
    );
  }

  const layer = data.layers?.find(
    (item) => item.name.trim().toLowerCase() === SURGE_LAYER_NAME.toLowerCase(),
  );
  if (!layer) {
    throw new SurgeError(
      `Could not find the "${SURGE_LAYER_NAME}" layer in the FDEM service directory.`,
    );
  }

  cachedLayerId = layer.id;
  return layer.id;
}

/**
 * Look up FDEM/RPC storm surge zone (SLOSH MOM) at a point.
 */
export async function lookupStormSurge(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<SurgeResult> {
  const layerId = await findLayerId(timeoutMs);
  const url = new URL(`${SURGE_FEATURE_SERVER}/${layerId}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "false");
  url.searchParams.set("f", "json");

  const response = await fetchWithTimeout(url.toString(), timeoutMs);
  if (!response.ok) {
    throw new SurgeError(
      "The FDEM storm surge zone service returned an error. Please try again later.",
    );
  }

  let data: {
    error?: { message?: string };
    features?: SurgeFeature[];
  };
  try {
    data = await response.json();
  } catch {
    throw new SurgeError(
      "The FDEM storm surge zone service returned an unexpected response.",
    );
  }

  if (data.error) {
    throw new SurgeError(
      data.error.message ??
        "The FDEM storm surge zone service returned an error. Please try again later.",
    );
  }

  const features = data.features ?? [];
  if (features.length === 0) {
    return {
      inStormSurgeZone: false,
      category: null,
      categoryLabel: null,
      county: null,
      region: null,
      countyZoneId: null,
      source: "FDEM / RPC Storm Surge Zones (SLOSH MOM)",
      retrievedAt: new Date().toISOString(),
    };
  }

  // If multiple polygons ever intersect, prefer the lowest numbered category
  // (most frequently inundated / earliest surge).
  const ranked = [...features].sort((a, b) => {
    const aCat = clean(a.attributes?.CAT)?.toUpperCase() ?? "Z";
    const bCat = clean(b.attributes?.CAT)?.toUpperCase() ?? "Z";
    const aNum = Number(aCat);
    const bNum = Number(bCat);
    if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum;
    if (Number.isFinite(aNum)) return -1;
    if (Number.isFinite(bNum)) return 1;
    return aCat.localeCompare(bCat);
  });

  const attrs = ranked[0]?.attributes;
  const category = clean(attrs?.CAT);

  return {
    inStormSurgeZone: true,
    category,
    categoryLabel: formatCategoryLabel(category),
    county: formatCounty(attrs?.COUNTY),
    region: clean(attrs?.REGION),
    countyZoneId: clean(attrs?.COUNTY_SSZ),
    source: "FDEM / RPC Storm Surge Zones (SLOSH MOM)",
    retrievedAt: new Date().toISOString(),
  };
}
