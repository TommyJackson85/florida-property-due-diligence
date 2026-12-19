/**
 * Condo-screening flood provider.
 * Primary: FEMA NFHL flood hazard zone (point-in-polygon).
 * Context: OpenFEMA NFIP Community Status Book (participation + CRS class).
 */

import {
  FemaError,
  lookupFirmPanelEffectiveDate,
  lookupFloodHazard,
} from "@/lib/fema";
import { floodZoneNote } from "@/lib/glossaries";
import { appUserAgent } from "@/lib/http/user-agent";

const DEFAULT_TIMEOUT_MS = 12_000;

export const FLOOD_NFHL_SOURCE = "FEMA National Flood Hazard Layer";
export const FLOOD_NFHL_SOURCE_URL =
  "https://www.fema.gov/flood-maps/national-flood-hazard-layer";

export const FLOOD_OPENFEMA_SOURCE =
  "OpenFEMA NFIP Community Status Book";
export const FLOOD_OPENFEMA_SOURCE_URL =
  "https://www.fema.gov/openfema-data-page/nfip-community-status-book-v1";

export const FLOOD_OPENFEMA_ENDPOINT =
  "https://www.fema.gov/api/open/v1/NfipCommunityStatusBook";

const OPENFEMA_CSB_URL = FLOOD_OPENFEMA_ENDPOINT;

export class FloodProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FloodProviderError";
  }
}

export type NfipCommunityContext = {
  communityIdNumber: string;
  communityName: string;
  county: string | null;
  state: string;
  participatingInNfip: boolean;
  classRating: string | null;
  sfhaDiscount: string | null;
  nonSfhaDiscount: string | null;
  currentlyEffectiveMapDate: string | null;
  sanction: boolean | null;
};

export type FloodLookupResult = {
  status: "found" | "not_found" | "unknown";
  floodZone: string | null;
  inSpecialFloodHazardArea: boolean | null;
  zoneNote: string | null;
  community: NfipCommunityContext | null;
  /** Soft-fail detail when OpenFEMA enrichment could not run. */
  communityLookupNote: string | null;
  source: typeof FLOOD_NFHL_SOURCE;
  sourceUrl: typeof FLOOD_NFHL_SOURCE_URL;
  communitySource: typeof FLOOD_OPENFEMA_SOURCE;
  communitySourceUrl: typeof FLOOD_OPENFEMA_SOURCE_URL;
  /** OpenFEMA API endpoint URL cited with the community context. */
  communityEndpoint: typeof FLOOD_OPENFEMA_ENDPOINT;
  /** FIRM panel EFF_DATE (YYYY-MM-DD) or null when NFHL did not return one. */
  firmPanelEffectiveDate: string | null;
  retrievedAt: string;
};

type CsbRow = {
  communityIdNumber?: string | null;
  communityName?: string | null;
  county?: string | null;
  state?: string | null;
  participatingInNFIP?: boolean | number | string | null;
  classRating?: string | number | null;
  sfhaDiscount?: string | null;
  nonSfhaDiscount?: string | null;
  currentlyEffectiveMapDate?: string | null;
  sanction?: boolean | null;
};

function truthyParticipating(value: CsbRow["participatingInNFIP"]): boolean {
  if (value === true || value === 1 || value === "1") return true;
  if (typeof value === "string" && value.trim().toLowerCase() === "true") {
    return true;
  }
  return false;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": appUserAgent(),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Normalize place names for NFIP Community Status Book matching. */
export function normalizeCommunityPlace(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .toUpperCase()
    .replace(/,/g, " ")
    .replace(/\b(CITY|TOWN|VILLAGE|BOROUGH|COUNTY)\b/g, " ")
    .replace(/\bOF\b/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreCommunityMatch(
  row: CsbRow,
  cityKey: string,
  countyKey: string,
): number {
  const nameKey = normalizeCommunityPlace(row.communityName);
  const rowCounty = normalizeCommunityPlace(row.county);
  if (!nameKey) return 0;

  let score = 0;
  if (cityKey && nameKey === cityKey) score += 100;
  else if (cityKey && (nameKey.includes(cityKey) || cityKey.includes(nameKey))) {
    score += 70;
  }

  if (countyKey && rowCounty.includes(countyKey)) score += 20;
  // Prefer municipal rows over county-wide "*" when city matched.
  if (row.communityName?.includes("*")) score -= 5;
  return score;
}

function mapRow(row: CsbRow): NfipCommunityContext | null {
  const communityIdNumber = row.communityIdNumber?.trim();
  const communityName = row.communityName?.trim();
  if (!communityIdNumber || !communityName) return null;
  return {
    communityIdNumber,
    communityName,
    county: row.county?.trim() || null,
    state: (row.state ?? "FL").trim(),
    participatingInNfip: truthyParticipating(row.participatingInNFIP),
    classRating:
      row.classRating == null || String(row.classRating).trim() === ""
        ? null
        : String(row.classRating).trim(),
    sfhaDiscount: row.sfhaDiscount?.trim() || null,
    nonSfhaDiscount: row.nonSfhaDiscount?.trim() || null,
    currentlyEffectiveMapDate: row.currentlyEffectiveMapDate?.trim() || null,
    sanction: row.sanction ?? null,
  };
}

/**
 * Look up NFIP participation / CRS class for a Florida city + county.
 * Soft-fails: returns null + note instead of throwing.
 */
export async function lookupNfipCommunityContext(input: {
  city?: string | null;
  county?: string | null;
  state?: string | null;
  timeoutMs?: number;
}): Promise<{
  community: NfipCommunityContext | null;
  note: string | null;
}> {
  const state = (input.state ?? "FL").trim().toUpperCase() || "FL";
  const cityKey = normalizeCommunityPlace(input.city);
  const countyKey = normalizeCommunityPlace(input.county)?.replace(
    /\bCOUNTY\b/g,
    "",
  ).trim();

  if (!cityKey && !countyKey) {
    return {
      community: null,
      note: "No city/county available for OpenFEMA community match",
    };
  }

  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  // Prefer a city contains filter when available; otherwise county.
  const needle = (input.city ?? input.county ?? "").trim().toUpperCase();
  const filterParts = [`state eq '${state}'`];
  if (needle) {
    const escaped = needle.replace(/'/g, "''");
    filterParts.push(`contains(communityName,'${escaped}')`);
  }

  const url = new URL(OPENFEMA_CSB_URL);
  url.searchParams.set("$top", "25");
  url.searchParams.set("$filter", filterParts.join(" and "));

  let response: Response;
  try {
    response = await fetchWithTimeout(url.toString(), timeoutMs);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { community: null, note: "OpenFEMA community lookup timed out" };
    }
    return { community: null, note: "OpenFEMA community lookup unreachable" };
  }

  if (!response.ok) {
    return {
      community: null,
      note: `OpenFEMA community lookup returned HTTP ${response.status}`,
    };
  }

  let payload: { NfipCommunityStatusBook?: CsbRow[] };
  try {
    payload = (await response.json()) as { NfipCommunityStatusBook?: CsbRow[] };
  } catch {
    return { community: null, note: "OpenFEMA community lookup returned invalid JSON" };
  }

  const rows: CsbRow[] = [...(payload.NfipCommunityStatusBook ?? [])];
  if (rows.length === 0 && countyKey) {
    // Retry with county name only (unincorporated / missed city spelling).
    const countyUrl = new URL(OPENFEMA_CSB_URL);
    const countyNeedle = (input.county ?? "")
      .trim()
      .toUpperCase()
      .replace(/'/g, "''");
    countyUrl.searchParams.set("$top", "25");
    countyUrl.searchParams.set(
      "$filter",
      `state eq '${state}' and contains(county,'${countyNeedle}')`,
    );
    try {
      const countyResponse = await fetchWithTimeout(
        countyUrl.toString(),
        timeoutMs,
      );
      if (countyResponse.ok) {
        const countyPayload = (await countyResponse.json()) as {
          NfipCommunityStatusBook?: CsbRow[];
        };
        rows.push(...(countyPayload.NfipCommunityStatusBook ?? []));
      }
    } catch {
      // soft-fail
    }
  }

  if (rows.length === 0) {
    return {
      community: null,
      note: "No NFIP Community Status Book row matched this city/county",
    };
  }

  const scored = rows
    .map((row) => ({ row, score: scoreCommunityMatch(row, cityKey, countyKey) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      community: null,
      note: "NFIP community rows returned but none scored as a place match",
    };
  }

  // Ambiguous top scores → skip rather than guess wrong CRS class.
  if (
    scored.length > 1 &&
    scored[0]!.score === scored[1]!.score &&
    scored[0]!.row.communityIdNumber !== scored[1]!.row.communityIdNumber
  ) {
    return {
      community: null,
      note: "Multiple NFIP communities matched equally — confirm CID on FEMA Community Status Book",
    };
  }

  const mapped = mapRow(scored[0]!.row);
  return { community: mapped, note: mapped ? null : "Matched row missing CID/name" };
}

/**
 * Flood hazard zone + optional OpenFEMA NFIP community context.
 * NFHL failures become unknown/not_found (do not throw past the report builder).
 */
export async function lookupFloodForReport(input: {
  lat: number;
  lon: number;
  city?: string | null;
  county?: string | null;
  timeoutMs?: number;
}): Promise<FloodLookupResult> {
  const retrievedAt = new Date().toISOString();
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const communityPromise = lookupNfipCommunityContext({
    city: input.city,
    county: input.county,
    state: "FL",
    timeoutMs,
  });

  let floodZone: string | null = null;
  let inSpecialFloodHazardArea: boolean | null = null;
  let firmPanelEffectiveDate: string | null = null;
  let status: FloodLookupResult["status"] = "unknown";

  // hazards.fema.gov is intermittently flaky (TLS resets) — retry the whole
  // NFHL lookup a few times before soft-failing to unknown.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const hazard = await lookupFloodHazard(input.lat, input.lon, timeoutMs);
      floodZone = hazard.floodZone;
      inSpecialFloodHazardArea = hazard.inSpecialFloodHazardArea;
      firmPanelEffectiveDate = hazard.firmPanelEffectiveDate;
      status = "found";
      break;
    } catch (error) {
      if (error instanceof FemaError && error.status === 404) {
        status = "not_found";
        break;
      }
      status = "unknown";
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }

  const communityResult = await communityPromise;
  if (!firmPanelEffectiveDate) {
    firmPanelEffectiveDate = await lookupFirmPanelEffectiveDate(
      input.lat,
      input.lon,
      timeoutMs,
    );
  }

  return {
    status,
    floodZone,
    inSpecialFloodHazardArea,
    zoneNote: floodZone ? floodZoneNote(floodZone) : null,
    community: communityResult.community,
    communityLookupNote: communityResult.note,
    source: FLOOD_NFHL_SOURCE,
    sourceUrl: FLOOD_NFHL_SOURCE_URL,
    communitySource: FLOOD_OPENFEMA_SOURCE,
    communitySourceUrl: FLOOD_OPENFEMA_SOURCE_URL,
    communityEndpoint: FLOOD_OPENFEMA_ENDPOINT,
    firmPanelEffectiveDate,
    retrievedAt,
  };
}
