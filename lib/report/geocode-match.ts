/**
 * Pure helpers for confirming the Census geocoder match vs the entered address.
 * Never treats a geocode as verified title / survey — only shows what matched.
 */

import type { ReportGeocode } from "@/lib/types/report";

export const CENSUS_GEOCODER_SOURCE = "US Census Bureau Geocoder";
export const CENSUS_GEOCODER_SOURCE_URL =
  "https://geocoding.geo.census.gov/geocoder/";

/** Collapse punctuation / case for a soft equality check. */
export function normalizeAddressKey(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[.,#]/g, " ")
    .replace(/\s+/g, " ");
}

export function geocodeAddressesDiffer(
  queryAddress: string,
  matchedAddress: string,
): boolean {
  const q = normalizeAddressKey(queryAddress);
  const m = normalizeAddressKey(matchedAddress);
  if (!q || !m) return false;
  return q !== m;
}

export function buildReportGeocode(
  queryAddress: string,
  matchedAddress: string,
): ReportGeocode {
  return {
    queryAddress: queryAddress.trim(),
    matchedAddress: matchedAddress.trim(),
    source: CENSUS_GEOCODER_SOURCE,
    sourceUrl: CENSUS_GEOCODER_SOURCE_URL,
  };
}

/**
 * Short confirmation copy for UI / PDF.
 * When query and match align, still names the geocoder (never “verified”).
 */
export function geocodeConfirmationLines(
  geocode: ReportGeocode | null | undefined,
): { differs: boolean; lines: string[] } {
  if (!geocode) {
    return { differs: false, lines: [] };
  }
  const differs = geocodeAddressesDiffer(
    geocode.queryAddress,
    geocode.matchedAddress,
  );
  if (differs) {
    return {
      differs: true,
      lines: [
        `You entered: ${geocode.queryAddress}`,
        `Matched address: ${geocode.matchedAddress}`,
        `Confirm this is the intended building — match via ${geocode.source} (not a title survey).`,
      ],
    };
  }
  return {
    differs: false,
    lines: [
      `Address matched via ${geocode.source} (not a title survey).`,
    ],
  };
}
