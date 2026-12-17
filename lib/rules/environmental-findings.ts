/**
 * Pure mappers: legacy GIS environmental lookups → Finding records.
 * Supplemental context only — missing / soft-fail stays unknown (never safe).
 * Severity stays at watch/info so these do not drive continue/hold/pass alone.
 */

import type { CcclResult } from "@/lib/cccl";
import type { ContaminationResult } from "@/lib/contamination";
import type { SinkholeResult } from "@/lib/sinkhole";
import type { TanksResult } from "@/lib/tanks";
import type { Finding } from "@/lib/types/report";
import type { WetlandsResult } from "@/lib/wetlands";
import { withEvidence } from "@/lib/rules/evidence";

const CONTAMINATION_SOURCE_URL =
  "https://geodata.dep.state.fl.us/datasets/FDEP::dep-cleanup-sites/about";
const TANKS_SOURCE_URL =
  "https://geodata.dep.state.fl.us/datasets/FDEP::storage-tank-contamination-monitoring/about";
const WETLANDS_SOURCE_URL =
  "https://www.fws.gov/program/national-wetlands-inventory";
const SINKHOLE_SOURCE_URL =
  "https://geodata.dep.state.fl.us/datasets/FDEP::subsidence-incident-reports/about";
const CCCL_SOURCE_URL =
  "https://geodata.dep.state.fl.us/datasets/FDEP::coastal-construction-control-line/about";

/** Shown in UI + PDF when an env layer soft-fails or times out. */
export const ENV_DATA_UNAVAILABLE_LABEL = "Not checked - data unavailable";

export type EnvironmentalFindingKey =
  | "nearby_contamination"
  | "storage_tanks"
  | "wetlands"
  | "sinkhole_hazard"
  | "cccl_proximity";

const ENV_LAYER_META: Record<
  EnvironmentalFindingKey,
  { label: string; source: string; sourceUrl: string }
> = {
  nearby_contamination: {
    label: "Cleanup / brownfield sites",
    source: "FDEP Open Data Cleanup / Brownfields",
    sourceUrl: CONTAMINATION_SOURCE_URL,
  },
  storage_tanks: {
    label: "Storage tanks / discharges",
    source: "FDEP Storage Tank Contamination Monitoring (STCM)",
    sourceUrl: TANKS_SOURCE_URL,
  },
  wetlands: {
    label: "Wetlands (NWI)",
    source: "USFWS National Wetlands Inventory",
    sourceUrl: WETLANDS_SOURCE_URL,
  },
  sinkhole_hazard: {
    label: "Sinkhole / subsidence",
    source: "Florida Geological Survey (FDEP Open Data)",
    sourceUrl: SINKHOLE_SOURCE_URL,
  },
  cccl_proximity: {
    label: "Coastal Construction Control Line",
    source: "FDEP Coastal Construction Control Line",
    sourceUrl: CCCL_SOURCE_URL,
  },
};

/**
 * Explicit unknown for a failed / timed-out env layer (never omit, never "safe").
 */
export function unknownEnvironmentalFinding(
  key: EnvironmentalFindingKey,
  reason: string,
  retrievedAt: string = new Date().toISOString(),
): Finding {
  const meta = ENV_LAYER_META[key];
  const detail = reason.trim() || "service unavailable";
  return withEvidence(
    {
      key,
      label: meta.label,
      category: "environmental",
      status: "unknown",
      value: `${ENV_DATA_UNAVAILABLE_LABEL} (${detail})`,
      severity: "info",
      source: meta.source,
      sourceUrl: meta.sourceUrl,
      retrievedAt,
    },
    {
      matchMethod: "environmental GIS layer unavailable or timed out",
      matchConfidence: "medium",
    },
  );
}

const ENV_MATCH_METHOD: Record<EnvironmentalFindingKey, string> = {
  nearby_contamination:
    "FDEP cleanup/brownfield point-in-polygon or proximity search",
  storage_tanks: "FDEP STCM proximity search",
  wetlands: "NWI point-in-polygon or proximity search",
  sinkhole_hazard:
    "FGS sinkhole-type area / subsidence proximity search",
  cccl_proximity: "FDEP CCCL proximity search",
};

function withEnvEvidence(finding: Finding): Finding {
  const key = finding.key as EnvironmentalFindingKey;
  if (finding.matchConfidence) return finding;
  if (!(key in ENV_MATCH_METHOD)) return finding;
  if (finding.status === "unknown") {
    return withEvidence(finding, {
      matchMethod: "environmental GIS layer unavailable or timed out",
      matchConfidence: "medium",
    });
  }
  return withEvidence(finding, {
    matchMethod: ENV_MATCH_METHOD[key],
    matchConfidence: "high",
  });
}

function miles(n: number): string {
  return `${n.toFixed(2)} mi`;
}

export function buildContaminationFinding(
  result: ContaminationResult,
): Finding {
  const { source, retrievedAt } = result;
  if (result.inBrownfieldSite) {
    return {
      key: "nearby_contamination",
      label: "Cleanup / brownfield sites",
      category: "environmental",
      status: "found",
      value: `Inside a mapped brownfield site${
        result.brownfieldSiteName ? ` (${result.brownfieldSiteName})` : ""
      }${
        result.nearbyCount > 0
          ? ` — ${result.nearbyCount} cleanup site(s) within ${result.searchRadiusMiles} mi`
          : ""
      }`,
      severity: "watch",
      source,
      sourceUrl: CONTAMINATION_SOURCE_URL,
      retrievedAt,
    };
  }

  if (result.nearbyCount > 0) {
    const nearest = result.nearest[0];
    return {
      key: "nearby_contamination",
      label: "Cleanup / brownfield sites",
      category: "environmental",
      status: "found",
      value: `${result.nearbyCount} cleanup site(s) within ${result.searchRadiusMiles} mi${
        nearest
          ? ` — nearest ${nearest.name} at ${miles(nearest.distanceMiles)}`
          : ""
      }`,
      severity: "watch",
      source,
      sourceUrl: CONTAMINATION_SOURCE_URL,
      retrievedAt,
    };
  }

  return {
    key: "nearby_contamination",
    label: "Cleanup / brownfield sites",
    category: "environmental",
    status: "not_found",
    value: `No FDEP cleanup sites within ${result.searchRadiusMiles} mi; not inside a mapped brownfield`,
    severity: "info",
    source,
    sourceUrl: CONTAMINATION_SOURCE_URL,
    retrievedAt,
  };
}

export function buildTanksFinding(result: TanksResult): Finding {
  const { source, retrievedAt } = result;
  const total = result.nearbyFacilityCount + result.nearbyDischargeCount;
  if (total === 0) {
    return {
      key: "storage_tanks",
      label: "Storage tanks / discharges",
      category: "environmental",
      status: "not_found",
      value: `No STCM tank facilities or discharges within ${result.searchRadiusMiles} mi`,
      severity: "info",
      source,
      sourceUrl: TANKS_SOURCE_URL,
      retrievedAt,
    };
  }

  const nearestFacility = result.nearestFacilities[0];
  const nearestDischarge = result.nearestDischarges[0];
  const bits = [
    result.nearbyFacilityCount > 0
      ? `${result.nearbyFacilityCount} tank facility(ies)`
      : null,
    result.nearbyDischargeCount > 0
      ? `${result.nearbyDischargeCount} discharge record(s)`
      : null,
    nearestFacility
      ? `nearest facility ${nearestFacility.name} at ${miles(nearestFacility.distanceMiles)}`
      : nearestDischarge
        ? `nearest discharge ${nearestDischarge.name} at ${miles(nearestDischarge.distanceMiles)}`
        : null,
  ].filter(Boolean);

  return {
    key: "storage_tanks",
    label: "Storage tanks / discharges",
    category: "environmental",
    status: "found",
    value: `${bits.join(" — ")} within ${result.searchRadiusMiles} mi`,
    severity: "watch",
    source,
    sourceUrl: TANKS_SOURCE_URL,
    retrievedAt,
  };
}

export function buildWetlandsFinding(result: WetlandsResult): Finding {
  const { source, retrievedAt } = result;
  if (result.inWetland) {
    return {
      key: "wetlands",
      label: "Wetlands (NWI)",
      category: "environmental",
      status: "found",
      value: `Point is inside a National Wetlands Inventory polygon${
        result.wetlandType ? ` — ${result.wetlandType}` : ""
      }${result.acres != null ? ` (${result.acres} acres)` : ""}`,
      severity: "watch",
      source,
      sourceUrl: WETLANDS_SOURCE_URL,
      retrievedAt,
    };
  }

  if (result.nearbyCount > 0) {
    const nearest = result.nearest[0];
    return {
      key: "wetlands",
      label: "Wetlands (NWI)",
      category: "environmental",
      status: "found",
      value: `${result.nearbyCount} wetland(s) within ${result.searchRadiusMiles} mi${
        nearest
          ? ` — nearest ${nearest.wetlandType} at ${miles(nearest.distanceMiles)}`
          : ""
      }`,
      severity: "info",
      source,
      sourceUrl: WETLANDS_SOURCE_URL,
      retrievedAt,
    };
  }

  return {
    key: "wetlands",
    label: "Wetlands (NWI)",
    category: "environmental",
    status: "not_found",
    value: `Not inside an NWI wetland; none within ${result.searchRadiusMiles} mi`,
    severity: "info",
    source,
    sourceUrl: WETLANDS_SOURCE_URL,
    retrievedAt,
  };
}

export function buildSinkholeFinding(result: SinkholeResult): Finding {
  const { source, retrievedAt } = result;
  const bits: string[] = [];
  if (result.sinkholeTypeArea) {
    bits.push(`Mapped sinkhole-type area: ${result.sinkholeTypeArea}`);
  }
  if (result.nearbyCount > 0) {
    const nearest = result.nearest[0];
    bits.push(
      `${result.nearbyCount} subsidence incident(s) within ${result.searchRadiusMiles} mi${
        nearest ? ` — nearest at ${miles(nearest.distanceMiles)}` : ""
      }`,
    );
  }

  if (bits.length === 0) {
    return {
      key: "sinkhole_hazard",
      label: "Sinkhole / subsidence",
      category: "environmental",
      status: "not_found",
      value: `No FGS subsidence incidents within ${result.searchRadiusMiles} mi; no sinkhole-type area at point`,
      severity: "info",
      source,
      sourceUrl: SINKHOLE_SOURCE_URL,
      retrievedAt,
    };
  }

  return {
    key: "sinkhole_hazard",
    label: "Sinkhole / subsidence",
    category: "environmental",
    status: "found",
    value: bits.join(" — "),
    severity: result.nearbyCount > 0 ? "watch" : "info",
    source,
    sourceUrl: SINKHOLE_SOURCE_URL,
    retrievedAt,
  };
}

export function buildCcclFinding(result: CcclResult): Finding {
  const { source, retrievedAt } = result;
  if (!result.nearCccl || result.nearestDistanceMiles == null) {
    return {
      key: "cccl_proximity",
      label: "Coastal Construction Control Line",
      category: "environmental",
      status: "not_found",
      value: `No CCCL within ${result.searchRadiusMiles} mi`,
      severity: "info",
      source,
      sourceUrl: CCCL_SOURCE_URL,
      retrievedAt,
    };
  }

  return {
    key: "cccl_proximity",
    label: "Coastal Construction Control Line",
    category: "environmental",
    status: "found",
    value: `Nearest CCCL ${miles(result.nearestDistanceMiles)} away${
      result.county ? ` (${result.county}` : ""
    }${result.establishedYear ? `, est. ${result.establishedYear}` : ""}${
      result.county ? ")" : ""
    }`,
    severity: result.nearestDistanceMiles < 0.25 ? "watch" : "info",
    source,
    sourceUrl: CCCL_SOURCE_URL,
    retrievedAt,
  };
}

/** Append environmental findings (replace any prior env keys). */
export function mergeEnvironmentalFindings(
  existing: Finding[],
  environmental: Finding[],
): Finding[] {
  const decorated = environmental.map(withEnvEvidence);
  const envKeys = new Set(decorated.map((f) => f.key));
  return [
    ...existing.filter((f) => !envKeys.has(f.key)),
    ...decorated,
  ];
}
