import { appUserAgent } from "@/lib/http/user-agent";

const CENSUS_GEOCODER_URL =
  "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

const DEFAULT_TIMEOUT_MS = 12_000;

export class GeocodeError extends Error {
  /** HTTP-ish status hint for the API route (400 client, 502 upstream). */
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "GeocodeError";
    this.status = status;
  }
}

export type GeocodeResult = {
  address: string;
  lat: number;
  lon: number;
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
      headers: {
        "User-Agent": appUserAgent("geocode"),
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new GeocodeError(
        "The address lookup timed out. Please try again in a moment.",
        502,
      );
    }
    throw new GeocodeError(
      "We couldn't reach the address lookup service. Please try again later.",
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Geocode a US address to lat/lon via the free US Census Geocoder.
 */
export async function geocodeAddress(
  address: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<GeocodeResult> {
  const trimmed = address.trim();
  if (!trimmed) {
    throw new GeocodeError("Please enter an address to check.");
  }

  const url = new URL(CENSUS_GEOCODER_URL);
  url.searchParams.set("address", trimmed);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");

  let response: Response;
  try {
    response = await fetchWithTimeout(url.toString(), timeoutMs);
  } catch (error) {
    if (error instanceof GeocodeError) throw error;
    throw new GeocodeError(
      "We couldn't reach the address lookup service. Please try again later.",
      502,
    );
  }

  if (!response.ok) {
    throw new GeocodeError(
      "The address lookup service returned an error. Please try again later.",
      502,
    );
  }

  let data: {
    result?: {
      addressMatches?: Array<{
        matchedAddress?: string;
        coordinates?: { x?: number; y?: number };
      }>;
    };
  };

  try {
    data = await response.json();
  } catch {
    throw new GeocodeError(
      "The address lookup service returned an unexpected response.",
      502,
    );
  }

  const match = data.result?.addressMatches?.[0];
  if (
    !match?.coordinates ||
    match.coordinates.x == null ||
    match.coordinates.y == null
  ) {
    throw new GeocodeError(
      "No matching US address was found. Check the spelling and try a full street address.",
    );
  }

  return {
    address: match.matchedAddress ?? trimmed,
    lat: match.coordinates.y,
    lon: match.coordinates.x,
  };
}
