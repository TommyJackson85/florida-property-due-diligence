import { appUserAgent } from "@/lib/http/user-agent";

const SEPTIC_MAP_SERVER =
  "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData/SEPTIC_SYSTEMS/MapServer";

const SEPTIC_LAYER_ID = 0;

const DEFAULT_TIMEOUT_MS = 15_000;
const SEARCH_RADIUS_MILES = 1;
const MAX_NEARBY = 5;

const OUT_FIELDS = [
  "PHY_ADD1",
  "PHY_CITY",
  "PHY_ZIPCD",
  "PARCELNO",
  "WW",
  "WW_UPD",
  "WW_SRC_NAM",
  "WW_SRC_TYP",
  "BLT_STATUS",
  "ACRES",
].join(",");

const WW_LABELS: Record<string, string> = {
  KnownSeptic: "Known septic",
  LikelySeptic: "Likely septic",
  SWLSeptic: "Statewide inventory septic",
  EstSeptic: "Estimated septic",
  KnownSewer: "Known sewer",
  LikelySewer: "Likely sewer",
};

export class SepticError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SepticError";
  }
}

export type NearbySepticSystem = {
  address: string | null;
  city: string | null;
  zip: string | null;
  parcelId: string | null;
  wastewaterClass: string | null;
  wastewaterClassLabel: string | null;
  inventoryYear: string | null;
  sourceName: string | null;
  sourceType: string | null;
  builtStatus: string | null;
  acres: number | null;
  distanceMiles: number;
};

export type SepticResult = {
  searchRadiusMiles: number;
  nearbyCount: number;
  nearest: NearbySepticSystem[];
  source: "FDEP Septic Systems";
  retrievedAt: string;
};

type SepticFeature = {
  attributes?: {
    PHY_ADD1?: string | null;
    PHY_CITY?: string | null;
    PHY_ZIPCD?: string | null;
    PARCELNO?: string | null;
    WW?: string | null;
    WW_UPD?: string | number | null;
    WW_SRC_NAM?: string | null;
    WW_SRC_TYP?: string | null;
    BLT_STATUS?: string | null;
    ACRES?: number | null;
  };
  geometry?: { x?: number; y?: number };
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
      throw new SepticError(
        "The septic system lookup timed out. Please try again in a moment.",
      );
    }
    throw new SepticError(
      "We couldn't reach the FDEP septic system service. Please try again later.",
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

function wwLabel(code: string | null): string | null {
  if (!code) return null;
  return (
    WW_LABELS[code] ??
    code.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/SWL/g, "Statewide")
  );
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

async function queryJson(
  url: string,
  timeoutMs: number,
): Promise<{
  error?: { message?: string };
  features?: unknown[];
}> {
  const response = await fetchWithTimeout(url, timeoutMs);
  if (!response.ok) {
    throw new SepticError(
      "The FDEP septic system service returned an error. Please try again later.",
    );
  }

  try {
    return await response.json();
  } catch {
    throw new SepticError(
      "The FDEP septic system service returned an unexpected response.",
    );
  }
}

/**
 * Look up FDEP septic-system inventory points within 1 mile.
 */
export async function lookupSeptic(
  lat: number,
  lon: number,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<SepticResult> {
  const url = new URL(`${SEPTIC_MAP_SERVER}/${SEPTIC_LAYER_ID}/query`);
  url.searchParams.set("geometry", `${lon},${lat}`);
  url.searchParams.set("geometryType", "esriGeometryPoint");
  url.searchParams.set("inSR", "4326");
  url.searchParams.set("outSR", "4326");
  url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
  url.searchParams.set("distance", String(SEARCH_RADIUS_MILES));
  url.searchParams.set("units", "esriSRUnit_StatuteMile");
  url.searchParams.set("outFields", OUT_FIELDS);
  url.searchParams.set("returnGeometry", "true");
  url.searchParams.set("f", "json");

  const data = await queryJson(url.toString(), timeoutMs);
  if (data.error) {
    throw new SepticError(
      data.error.message ??
        "The FDEP septic system service returned an error. Please try again later.",
    );
  }

  const scored: NearbySepticSystem[] = [];
  const seen = new Set<string>();

  for (const feature of (data.features ?? []) as SepticFeature[]) {
    const x = feature.geometry?.x;
    const y = feature.geometry?.y;
    if (typeof x !== "number" || typeof y !== "number") continue;

    const distanceMiles = Math.max(
      0,
      Math.round(haversineMiles(lat, lon, y, x) * 1000) / 1000,
    );
    if (distanceMiles > SEARCH_RADIUS_MILES + 0.05) continue;

    const parcelId = clean(feature.attributes?.PARCELNO);
    const address = clean(feature.attributes?.PHY_ADD1);
    const key = parcelId ?? `${address ?? ""}|${x}|${y}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const acres = feature.attributes?.ACRES;
    const ww = clean(feature.attributes?.WW);
    scored.push({
      address,
      city: clean(feature.attributes?.PHY_CITY),
      zip: clean(feature.attributes?.PHY_ZIPCD),
      parcelId,
      wastewaterClass: ww,
      wastewaterClassLabel: wwLabel(ww),
      inventoryYear: clean(feature.attributes?.WW_UPD),
      sourceName: clean(feature.attributes?.WW_SRC_NAM),
      sourceType: clean(feature.attributes?.WW_SRC_TYP),
      builtStatus: clean(feature.attributes?.BLT_STATUS),
      acres: typeof acres === "number" && Number.isFinite(acres) ? acres : null,
      distanceMiles: Math.min(distanceMiles, SEARCH_RADIUS_MILES),
    });
  }

  scored.sort((a, b) => a.distanceMiles - b.distanceMiles);

  return {
    searchRadiusMiles: SEARCH_RADIUS_MILES,
    nearbyCount: scored.length,
    nearest: scored.slice(0, MAX_NEARBY),
    source: "FDEP Septic Systems",
    retrievedAt: new Date().toISOString(),
  };
}
