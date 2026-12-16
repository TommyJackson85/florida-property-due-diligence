/**
 * Pure helpers for shareable screening report URLs.
 * Links encode only the address query — no auth or session state.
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
