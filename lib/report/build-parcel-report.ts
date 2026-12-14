import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import {
  lookupDbprCondoProject,
  DbprCondoProviderError,
} from "@/lib/providers/dbpr/condo-registry";
import { lookupSirsFiling } from "@/lib/providers/dbpr/sirs";
import {
  lookupParcelBuildingFacts,
  ParcelProviderError,
} from "@/lib/providers/parcel";
import {
  buildDbprFindings,
  mergeDbprFindings,
} from "@/lib/rules/dbpr-findings";
import {
  buildParcelFindings,
  mergeParcelFindings,
} from "@/lib/rules/parcel-findings";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import type { Report } from "@/lib/types/report";

export type BuildParcelReportResult =
  | { ok: true; report: Report }
  | { ok: false; error: string };

/**
 * Geocode an address, load DOR parcel facts + DBPR condo/SIRS snapshots,
 * and merge into a screening Report.
 * Outcome stays hold until the rules engine (PR 9) owns scoring.
 */
export async function buildParcelReport(
  address: string,
): Promise<BuildParcelReportResult> {
  try {
    const geo = await geocodeAddress(address);
    const facts = await lookupParcelBuildingFacts(geo.lat, geo.lon);

    // Prefer the geocoded / requested street address for DBPR matching.
    // Parcel centroids can land in an adjacent project (e.g. 90 vs 40 Alton).
    let condo = await lookupDbprCondoProject({
      address: geo.address,
      county: facts.county,
    });
    if (
      condo.status !== "found" &&
      facts.physicalAddress &&
      facts.physicalAddress.trim().toUpperCase() !==
        geo.address.trim().toUpperCase()
    ) {
      const fallback = await lookupDbprCondoProject({
        address: facts.physicalAddress,
        county: facts.county,
      });
      if (fallback.status === "found") condo = fallback;
    }

    const sirs = await lookupSirsFiling({
      projectNumber: condo.match?.projectNumber ?? null,
      associationName:
        condo.match?.managingEntityName ?? condo.match?.condoName ?? null,
      city: facts.city,
      county: facts.county ?? condo.match?.county ?? null,
    });

    const parcelFindings = buildParcelFindings(facts);
    const dbprFindings = buildDbprFindings(condo, sirs);

    let findings = mergeParcelFindings(
      buildSkeletonFindings(facts.retrievedAt),
      parcelFindings,
    );
    findings = mergeDbprFindings(findings, dbprFindings);

    const unknownKeys = findings
      .filter((f) => f.status === "unknown")
      .map((f) => f.label);

    return {
      ok: true,
      report: {
        address: geo.address,
        findings,
        outcome: "hold",
        outcomeReasons: [
          "Parcel and building facts loaded from Florida DOR Statewide Cadastral",
          "DBPR condo registry / SIRS status from local snapshots (refresh weekly)",
          "Continue / hold / pass rules engine lands in a later PR — default outcome is hold",
          ...(unknownKeys.length > 0
            ? [`Unknown items remain: ${unknownKeys.join(", ")}`]
            : []),
        ],
        checklist: [],
      },
    };
  } catch (error) {
    if (
      error instanceof GeocodeError ||
      error instanceof ParcelProviderError ||
      error instanceof DbprCondoProviderError
    ) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        "Something went wrong while looking up parcel and DBPR facts for this address.",
    };
  }
}
