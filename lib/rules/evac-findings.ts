import type { EvacuationResult } from "@/lib/evac";
import type { Finding, FindingSeverity } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";
import { mergeFinding } from "@/lib/rules/merge-finding";

export const EVAC_SOURCE_URL =
  "https://www.floridadisaster.org/knowyourzone/";

function evacSeverity(result: EvacuationResult): FindingSeverity {
  if (!result.inEvacuationZone || !result.zone) return "info";
  // Coastal ordered zones are material for insurance / storm planning, not alone a deal-killer.
  return "watch";
}

/**
 * Pure mapper: FDEM Know Your Zone → evacuation_zone Finding.
 * Outside a mapped zone is a real `found` answer — never invents “safe.”
 */
export function buildEvacuationFinding(result: EvacuationResult): Finding {
  if (result.inEvacuationZone && result.zone) {
    const bits = [
      `Zone ${result.zone}`,
      result.county ? `${result.county} County` : null,
      result.region ? `region ${result.region}` : null,
      result.orderStatus ? `order status ${result.orderStatus}` : null,
      "confirm current Know Your Zone orders against the association hurricane plan",
    ].filter(Boolean);

    return withEvidence(
      {
        key: "evacuation_zone",
        label: "Hurricane evacuation zone",
        category: "flood",
        status: "found",
        value: bits.join(" — "),
        severity: evacSeverity(result),
        source: result.source,
        sourceUrl: EVAC_SOURCE_URL,
        retrievedAt: result.retrievedAt,
      },
      {
        matchMethod: "point-in-polygon (Florida Know Your Zone)",
        matchConfidence: "high",
      },
    );
  }

  return withEvidence(
    {
      key: "evacuation_zone",
      label: "Hurricane evacuation zone",
      category: "flood",
      status: "found",
      value:
        "Not in a mapped Florida Know Your Zone evacuation polygon at this point — verify locally; zones and orders change",
      severity: "info",
      source: result.source,
      sourceUrl: EVAC_SOURCE_URL,
      retrievedAt: result.retrievedAt,
    },
    {
      matchMethod: "point outside Know Your Zone polygons at geocode",
      matchConfidence: "high",
    },
  );
}

/** Soft-fail stub when the Know Your Zone service is unavailable. */
export function unknownEvacuationFinding(retrievedAt: string): Finding {
  return withEvidence(
    {
      key: "evacuation_zone",
      label: "Hurricane evacuation zone",
      category: "flood",
      status: "unknown",
      value: "Know Your Zone evacuation data could not be confirmed for this location",
      severity: "info",
      source: "Florida Know Your Zone (FDEM)",
      sourceUrl: EVAC_SOURCE_URL,
      retrievedAt,
    },
    {
      matchMethod: "Know Your Zone service unavailable",
      matchConfidence: "medium",
    },
  );
}

export function mergeEvacuationFinding(
  base: Finding[],
  evacFinding: Finding,
): Finding[] {
  return mergeFinding(base, evacFinding);
}
