/**
 * Shared identifying User-Agent for Node refresh scripts and the Next app.
 * Honest product string + repo URL — never spoof Chrome/Firefox to bypass bots.
 */

export const APP_USER_AGENT =
  "florida-property-due-diligence/0.1 (+https://github.com/TommyJackson85/florida-property-due-diligence)";

/** Optional purpose tag, e.g. `geocode`, `nfhl`, `snapshot refresh`. */
export function appUserAgent(purpose) {
  const tag = typeof purpose === "string" ? purpose.trim() : "";
  if (!tag) return APP_USER_AGENT;
  return `${APP_USER_AGENT} (${tag})`;
}
