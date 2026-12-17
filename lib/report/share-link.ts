/**
 * Pure helpers for shareable screening report / compare URLs.
 * Links encode only address query params — no auth or session state.
 */

/**
 * Build a same-origin path that re-runs screening for an address.
 * Returns null when the address is empty after trim.
 */
export function buildReportSharePath(address: string): string | null {
  const trimmed = address.trim();
  if (!trimmed) return null;
  return `/report?address=${encodeURIComponent(trimmed)}`;
}

/**
 * Absolute URL for clipboard share, given an origin (e.g. window.location.origin).
 */
export function buildReportShareUrl(
  origin: string,
  address: string,
): string | null {
  const path = buildReportSharePath(address);
  if (!path) return null;
  const base = origin.trim().replace(/\/$/, "");
  if (!base) return null;
  return `${base}${path}`;
}

/**
 * Build a same-origin path that re-runs a two-address compare.
 * Returns null when either address is empty after trim.
 */
export function buildCompareSharePath(
  addressA: string,
  addressB: string,
): string | null {
  const a = addressA.trim();
  const b = addressB.trim();
  if (!a || !b) return null;
  return `/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
}

/**
 * Absolute compare URL for clipboard share.
 */
export function buildCompareShareUrl(
  origin: string,
  addressA: string,
  addressB: string,
): string | null {
  const path = buildCompareSharePath(addressA, addressB);
  if (!path) return null;
  const base = origin.trim().replace(/\/$/, "");
  if (!base) return null;
  return `${base}${path}`;
}
