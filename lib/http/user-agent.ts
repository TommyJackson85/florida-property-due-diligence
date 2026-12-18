/**
 * Identifying User-Agent for upstream public-data fetches.
 * Honest product string + repo URL so providers can contact the operator.
 * Do not spoof browser Chrome/Firefox strings to bypass bot protection.
 */

export const APP_USER_AGENT =
  "florida-property-due-diligence/0.1 (+https://github.com/TommyJackson85/florida-property-due-diligence)";

/** Optional purpose tag, e.g. `geocode`, `nfhl`, `snapshot refresh`. */
export function appUserAgent(purpose?: string): string {
  const tag = purpose?.trim();
  if (!tag) return APP_USER_AGENT;
  return `${APP_USER_AGENT} (${tag})`;
}
