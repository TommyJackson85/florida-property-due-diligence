import type { EvacuationResult } from "@/lib/evac";
import type { Finding, FindingSeverity } from "@/lib/types/report";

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
      "confirm current orders on Know Your Zone before closing travel plans",
    ].filter(Boolean);

    return {
      key: "evacuation_zone",
      label: "Hurricane evacuation zone",
      category: "flood",
      status: "found",
      value: bits.join(" — "),
      severity: evacSeverity(result),
      source: result.source,
      sourceUrl: EVAC_SOURCE_URL,
      retrievedAt: result.retrievedAt,
    };
  }

  return {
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
  };
}

/** Soft-fail stub when the Know Your Zone service is unavailable. */
export function unknownEvacuationFinding(retrievedAt: string): Finding {
  return {
    key: "evacuation_zone",
    label: "Hurricane evacuation zone",
    category: "flood",
    status: "unknown",
    value: "Know Your Zone evacuation data could not be confirmed for this location",
    severity: "info",
    source: "Florida Know Your Zone (FDEM)",
    sourceUrl: EVAC_SOURCE_URL,
    retrievedAt,
  };
}

export function mergeEvacuationFinding(
  base: Finding[],
  evacFinding: Finding,
): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  byKey.set(evacFinding.key, evacFinding);
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  if (!seen.has(evacFinding.key)) ordered.push(evacFinding);
  return ordered;
}
