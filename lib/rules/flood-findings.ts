import type { FloodLookupResult } from "@/lib/providers/flood";
import { nfhlNotice } from "@/lib/report/attribution";
import type { Finding, FindingSeverity } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";
import { mergeFinding } from "@/lib/rules/merge-finding";

function floodSeverity(result: FloodLookupResult): FindingSeverity {
  if (result.status !== "found" || !result.floodZone) return "info";
  const zone = result.floodZone.toUpperCase();
  if (zone.startsWith("V") || zone === "VE") return "red_flag";
  if (result.inSpecialFloodHazardArea) return "watch";
  if (zone.startsWith("A")) return "watch";
  return "info";
}

function communityBits(result: FloodLookupResult): string[] {
  const c = result.community;
  if (!c) {
    return result.communityLookupNote
      ? [`OpenFEMA: ${result.communityLookupNote}`]
      : [];
  }

  const bits = [
    `NFIP community ${c.communityName} (CID ${c.communityIdNumber})`,
    c.participatingInNfip ? "participating" : "not participating in NFIP",
  ];
  if (c.classRating) {
    bits.push(`CRS class ${c.classRating}`);
  }
  if (c.sfhaDiscount) {
    bits.push(`SFHA discount ${c.sfhaDiscount}`);
  }
  if (c.nonSfhaDiscount) {
    bits.push(`non-SFHA discount ${c.nonSfhaDiscount}`);
  }
  if (c.sanction) {
    bits.push("sanctioned community");
  }
  if (c.currentlyEffectiveMapDate) {
    bits.push(`map date ${c.currentlyEffectiveMapDate}`);
  }
  return [bits.join(" — ")];
}

function openFemaUsed(result: FloodLookupResult): boolean {
  return result.community != null || Boolean(result.communityLookupNote);
}

function withFloodAttribution(
  finding: Finding,
  result: FloodLookupResult,
): Finding {
  const value = [finding.value, nfhlNotice(result.firmPanelEffectiveDate)]
    .filter(Boolean)
    .join(" — ");
  const links = [...(finding.links ?? [])];
  if (openFemaUsed(result)) {
    links.push({
      label: "OpenFEMA API endpoint",
      url: result.communityEndpoint,
    });
  }
  return {
    ...finding,
    value,
    source: openFemaUsed(result)
      ? `${result.source}; ${result.communitySource}`
      : finding.source,
    links: links.length > 0 ? links : finding.links,
  };
}

/**
 * Pure mapper: flood lookup → flood_zone Finding.
 * Never invents a "safe" / no-flood conclusion from missing data.
 */
export function buildFloodFinding(result: FloodLookupResult): Finding {
  const sourceUrl = result.sourceUrl;

  if (result.status === "found" && result.floodZone) {
    const bits = [
      `Zone ${result.floodZone}`,
      result.inSpecialFloodHazardArea === true
        ? "inside Special Flood Hazard Area (SFHA)"
        : result.inSpecialFloodHazardArea === false
          ? "outside SFHA on the mapped floodplain"
          : null,
      result.zoneNote,
      ...communityBits(result),
    ].filter(Boolean);

    return withFloodAttribution(
      withEvidence(
        {
          key: "flood_zone",
          label: "FEMA flood zone",
          category: "flood",
          status: "found",
          value: bits.join(" — "),
          severity: floodSeverity(result),
          source: result.community
            ? `${result.source}; ${result.communitySource}`
            : result.source,
          sourceUrl,
          retrievedAt: result.retrievedAt,
        },
        {
          matchMethod: "point-in-polygon (FEMA NFHL) at geocoded address",
          matchConfidence: "high",
        },
      ),
      result,
    );
  }

  if (result.status === "not_found") {
    return withFloodAttribution(
      withEvidence(
        {
          key: "flood_zone",
          label: "FEMA flood zone",
          category: "flood",
          status: "not_found",
          value:
            "No flood hazard zone polygon found at this point in the FEMA NFHL" +
            (communityBits(result).length
              ? ` — ${communityBits(result).join(" — ")}`
              : ""),
          severity: "watch",
          source: result.source,
          sourceUrl,
          retrievedAt: result.retrievedAt,
        },
        {
          matchMethod: "no NFHL flood polygon at geocoded point",
          matchConfidence: "high",
        },
      ),
      result,
    );
  }

  return withFloodAttribution(
    withEvidence(
      {
        key: "flood_zone",
        label: "FEMA flood zone",
        category: "flood",
        status: "unknown",
        value:
          "FEMA NFHL flood zone could not be confirmed for this location" +
          (communityBits(result).length
            ? ` — ${communityBits(result).join(" — ")}`
            : ""),
        severity: "info",
        source: result.source,
        sourceUrl,
        retrievedAt: result.retrievedAt,
      },
      {
        matchMethod: "FEMA NFHL / OpenFEMA lookup incomplete",
        matchConfidence: "medium",
      },
    ),
    result,
  );
}

/** Merge flood finding into a full finding list by key (flood wins). */
export function mergeFloodFinding(
  base: Finding[],
  floodFinding: Finding,
): Finding[] {
  return mergeFinding(base, floodFinding);
}
