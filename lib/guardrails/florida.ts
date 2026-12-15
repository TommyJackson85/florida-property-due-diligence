/**
 * Florida-only gate for condo screening.
 * Public-record providers here are Florida-scoped; out-of-state hits must not
 * produce a continue/hold/pass score that looks like a FL screen.
 */

/** Rough mainland + Keys bounding box (WGS84). */
export const FLORIDA_BBOX = {
  minLat: 24.3,
  maxLat: 31.2,
  minLon: -87.8,
  maxLon: -79.8,
} as const;

const FL_STATE_TOKEN =
  /(?:^|[\s,])(?:FL|FLA|FLORIDA)(?:\s+\d{5}(?:-\d{4})?)?(?:\s*$|[\s,])/i;

/**
 * True when a matched / typed address clearly indicates Florida.
 */
export function addressIndicatesFlorida(address: string): boolean {
  return FL_STATE_TOKEN.test(address.trim());
}

/**
 * True when coordinates fall inside the Florida screening bbox.
 */
export function pointInFlorida(lat: number, lon: number): boolean {
  return (
    lat >= FLORIDA_BBOX.minLat &&
    lat <= FLORIDA_BBOX.maxLat &&
    lon >= FLORIDA_BBOX.minLon &&
    lon <= FLORIDA_BBOX.maxLon
  );
}

/**
 * Accept only when both the matched address and point look like Florida.
 */
export function assertFloridaScreeningTarget(input: {
  matchedAddress: string;
  lat: number;
  lon: number;
}): void {
  const inState =
    addressIndicatesFlorida(input.matchedAddress) &&
    pointInFlorida(input.lat, input.lon);

  if (!inState) {
    throw new FloridaGuardError(
      "This screening tool covers Florida addresses only. Enter a Florida street address (with FL or Florida).",
    );
  }
}

export class FloridaGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FloridaGuardError";
  }
}
