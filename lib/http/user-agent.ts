/**
 * Identifying User-Agent for upstream public-data fetches.
 * Re-exports the shared ESM module used by refresh scripts so the string
 * cannot drift. Do not spoof browser Chrome/Firefox strings.
 */

export {
  APP_USER_AGENT,
  appUserAgent,
} from "./user-agent.shared.mjs";
