import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import type { Report } from "@/lib/types/report";

/** Stable timestamp so fixture tests are deterministic. */
export const FIXTURE_RETRIEVED_AT = "1970-01-01T00:00:00.000Z";

/**
 * Static demo Report for the skeleton UI.
 * All findings are `unknown` — no invented "safe" values.
 * Outcome defaults to hold because key data is missing (PR 9 will own the rules).
 */
export function buildSkeletonReport(
  address = "Example condo address (not yet geocoded)",
): Report {
  return {
    address,
    findings: buildSkeletonFindings(FIXTURE_RETRIEVED_AT),
    outcome: "hold",
    outcomeReasons: [
      "Screening skeleton only — provider data not yet connected",
      "Key items are unknown; default outcome is hold until rules evaluate findings",
    ],
    checklist: [],
    location: null,
    floodZoneGeometry: null,
    parcelGeometry: null,
    evacZoneGeometry: null,
    wetlandGeometry: null,
  };
}
