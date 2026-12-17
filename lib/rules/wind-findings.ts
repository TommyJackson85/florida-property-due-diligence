import type { WindResult } from "@/lib/wind";
import type { Finding, FindingSeverity } from "@/lib/types/report";

export const WIND_SOURCE_URL =
  "https://www.floridabuilding.org/fbc/commission/FBC_0613/structural/ASCE_7.htm";

function windSeverity(result: WindResult): FindingSeverity {
  if (result.inHighVelocityHurricaneZone) return "watch";
  if (result.inWindBorneDebrisRegion) return "watch";
  if (result.riskCategoryIIWindMph >= 140) return "watch";
  return "info";
}

/**
 * Pure mapper: FBC / ASCE 7-22 wind design → wind_design Finding.
 * Never invents a “low wind / no debris” conclusion from a failed lookup.
 */
export function buildWindFinding(result: WindResult): Finding {
  const bits = [
    `Risk Category II design wind ${result.riskCategoryIIWindMph} mph`,
    result.county ? `${result.county} County` : null,
    result.inHighVelocityHurricaneZone
      ? "inside High-Velocity Hurricane Zone (HVHZ)"
      : "outside HVHZ on this screen",
    result.inWindBorneDebrisRegion
      ? "wind-borne debris region"
      : "not flagged as wind-borne debris region on this screen",
    result.method === "fbc-hvhz"
      ? "method: FBC statutory HVHZ speed"
      : "method: nearest ASCE 7-22 Cat II contour",
  ].filter(Boolean);

  return {
    key: "wind_design",
    label: "Wind design / HVHZ",
    category: "structure",
    status: "found",
    value: bits.join(" — "),
    severity: windSeverity(result),
    source: result.source,
    sourceUrl: WIND_SOURCE_URL,
    retrievedAt: result.retrievedAt,
  };
}

/** Soft-fail stub when wind contour / county lookup is unavailable. */
export function unknownWindFinding(retrievedAt: string): Finding {
  return {
    key: "wind_design",
    label: "Wind design / HVHZ",
    category: "structure",
    status: "unknown",
    value:
      "FBC / ASCE 7-22 wind design speed could not be confirmed for this location",
    severity: "info",
    source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
    sourceUrl: WIND_SOURCE_URL,
    retrievedAt,
  };
}

export function mergeWindFinding(
  base: Finding[],
  windFinding: Finding,
): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  byKey.set(windFinding.key, windFinding);
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  if (!seen.has(windFinding.key)) ordered.push(windFinding);
  return ordered;
}
