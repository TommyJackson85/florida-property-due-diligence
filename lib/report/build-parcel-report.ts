import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import {
  lookupDbprCondoProject,
  DbprCondoProviderError,
} from "@/lib/providers/dbpr/condo-registry";
import { lookupSirsFiling } from "@/lib/providers/dbpr/sirs";
import { lookupFloodForReport } from "@/lib/providers/flood";
import { buildLitigationAssist } from "@/lib/providers/litigation/assist";
import {
  lookupParcelBuildingFacts,
  ParcelProviderError,
} from "@/lib/providers/parcel";
import { lookupSunbizStanding } from "@/lib/providers/sunbiz/standing";
import { buildDocumentChecklist } from "@/lib/rules/checklist";
import {
  buildDbprFindings,
  mergeDbprFindings,
} from "@/lib/rules/dbpr-findings";
import {
  buildFloodFinding,
  mergeFloodFinding,
} from "@/lib/rules/flood-findings";
import {
  buildLitigationFinding,
  mergeLitigationFinding,
} from "@/lib/rules/litigation-findings";
import {
  buildMilestoneFinding,
  mergeMilestoneFinding,
  parseDeclarationYear,
} from "@/lib/rules/milestone";
import { evaluateScreeningOutcome } from "@/lib/rules/outcome";
import {
  buildParcelFindings,
  mergeParcelFindings,
} from "@/lib/rules/parcel-findings";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import {
  buildSunbizStandingFinding,
  mergeSunbizFinding,
} from "@/lib/rules/sunbiz-findings";
import type { Report } from "@/lib/types/report";

export type BuildParcelReportResult =
  | { ok: true; report: Report }
  | { ok: false; error: string };

/**
 * Geocode an address, load DOR parcel facts + DBPR condo/SIRS + Sunbiz +
 * FEMA flood / OpenFEMA community context + litigation clerk assist links,
 * build the document checklist, and score continue / hold / pass.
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

    const [sirs, flood] = await Promise.all([
      lookupSirsFiling({
        projectNumber: condo.match?.projectNumber ?? null,
        associationName:
          condo.match?.managingEntityName ?? condo.match?.condoName ?? null,
        city: facts.city,
        county: facts.county ?? condo.match?.county ?? null,
      }),
      lookupFloodForReport({
        lat: geo.lat,
        lon: geo.lon,
        city: facts.city,
        county: facts.county,
      }),
    ]);

    const sunbiz = lookupSunbizStanding({
      entityName: condo.match?.managingEntityName ?? null,
      fallbackName: condo.match?.condoName ?? null,
    });

    const litigationAssist = buildLitigationAssist({
      county: facts.county ?? condo.match?.county ?? null,
      managingEntityName: condo.match?.managingEntityName ?? null,
      condoName: condo.match?.condoName ?? null,
      associationName: condo.match?.managingEntityName ?? null,
    });

    const parcelFindings = buildParcelFindings(facts);
    const dbprFindings = buildDbprFindings(condo, sirs);
    const sunbizFinding = buildSunbizStandingFinding(sunbiz);
    const floodFinding = buildFloodFinding(flood);
    const litigationFinding = buildLitigationFinding(litigationAssist);
    const isCondoOrCoop =
      facts.isCondo === true || condo.status === "found"
        ? true
        : facts.isCondo === false && condo.status === "not_found"
          ? false
          : facts.isCondo;

    const milestone = buildMilestoneFinding({
      yearBuilt: facts.yearBuilt,
      declarationYear: parseDeclarationYear(condo.match?.recordedDate),
      // Statewide cadastral has no stories field — stay conditional.
      storiesAtLeastThree: facts.stories != null ? facts.stories >= 3 : null,
      isCondoOrCoop,
      retrievedAt: facts.retrievedAt,
    });

    let findings = mergeParcelFindings(
      buildSkeletonFindings(facts.retrievedAt),
      parcelFindings,
    );
    findings = mergeDbprFindings(findings, dbprFindings);
    findings = mergeMilestoneFinding(findings, milestone);
    findings = mergeSunbizFinding(findings, sunbizFinding);
    findings = mergeFloodFinding(findings, floodFinding);
    findings = mergeLitigationFinding(findings, litigationFinding);

    const checklist = buildDocumentChecklist(findings);
    const scored = evaluateScreeningOutcome(findings);

    return {
      ok: true,
      report: {
        address: geo.address,
        findings,
        outcome: scored.outcome,
        outcomeReasons: scored.reasons,
        checklist,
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
