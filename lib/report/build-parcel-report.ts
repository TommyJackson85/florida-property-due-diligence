import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import {
  lookupParcelBuildingFacts,
  ParcelProviderError,
} from "@/lib/providers/parcel";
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
 * Geocode an address, load DOR parcel facts, and merge into a screening Report.
 * Outcome stays hold until the rules engine (PR 9) owns scoring.
 */
export async function buildParcelReport(
  address: string,
): Promise<BuildParcelReportResult> {
  try {
    const geo = await geocodeAddress(address);
    const facts = await lookupParcelBuildingFacts(geo.lat, geo.lon);
    const parcelFindings = buildParcelFindings(facts);
    const findings = mergeParcelFindings(
      buildSkeletonFindings(facts.retrievedAt),
      parcelFindings,
    );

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
          "Continue / hold / pass rules engine lands in a later PR — default outcome is hold",
          ...(unknownKeys.length > 0
            ? [`Unknown items remain: ${unknownKeys.join(", ")}`]
            : []),
        ],
        checklist: [],
      },
    };
  } catch (error) {
    if (error instanceof GeocodeError || error instanceof ParcelProviderError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        "Something went wrong while looking up parcel facts for this address.",
    };
  }
}
