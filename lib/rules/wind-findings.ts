import {
  WIND_DESIGN_FEATURE_SERVER,
  type WindResult,
} from "@/lib/wind";
import type { Finding, FindingSeverity } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";
import { mergeFinding } from "@/lib/rules/merge-finding";

/** Same FGDL / ASCE 7-22 Cat II FeatureServer used by lookupWindDesign. */
export const WIND_SOURCE_URL = WIND_DESIGN_FEATURE_SERVER;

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

  return withEvidence(
    {
      key: "wind_design",
      label: "Wind design / HVHZ",
      category: "structure",
      status: "found",
      value: bits.join(" — "),
      severity: windSeverity(result),
      source: result.source,
      sourceUrl: WIND_SOURCE_URL,
      retrievedAt: result.retrievedAt,
    },
    {
      matchMethod:
        result.method === "fbc-hvhz"
          ? "county HVHZ statutory lookup (FBC)"
          : "nearest ASCE 7-22 Cat II wind contour",
      matchConfidence: "high",
    },
  );
}

/** Soft-fail stub when wind contour / county lookup is unavailable. */
export function unknownWindFinding(retrievedAt: string): Finding {
  return withEvidence(
    {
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
    },
    {
      matchMethod: "wind contour / HVHZ lookup unavailable",
      matchConfidence: "medium",
    },
  );
}

export function mergeWindFinding(
  base: Finding[],
  windFinding: Finding,
): Finding[] {
  return mergeFinding(base, windFinding);
}
