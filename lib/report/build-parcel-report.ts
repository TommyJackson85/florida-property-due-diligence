import {
  AddressGuardError,
  normalizeAddressInput,
} from "@/lib/guardrails/address";
import {
  DEFAULT_REPORT_DEADLINE_MS,
  DeadlineError,
  withDeadline,
} from "@/lib/guardrails/deadline";
import {
  assertFloridaScreeningTarget,
  FloridaGuardError,
} from "@/lib/guardrails/florida";
import { softLookup, softSync } from "@/lib/guardrails/soft";
import { geocodeAddress, GeocodeError } from "@/lib/geocode";
import { lookupCccl, CcclError } from "@/lib/cccl";
import {
  lookupContamination,
  ContaminationError,
} from "@/lib/contamination";
import { FemaError } from "@/lib/fema";
import {
  DBPR_CONDO_SOURCE,
  DBPR_CONDO_SOURCE_URL,
  lookupDbprCondoProject,
  DbprCondoProviderError,
  type DbprCondoLookupResult,
} from "@/lib/providers/dbpr/condo-registry";
import {
  DBPR_SIRS_SOURCE,
  DBPR_SIRS_SOURCE_URL,
  lookupSirsFiling,
  DbprSirsProviderError,
  type SirsLookupResult,
} from "@/lib/providers/dbpr/sirs";
import {
  lookupFloodForReport,
  FloodProviderError,
} from "@/lib/providers/flood";
import { buildLitigationAssist } from "@/lib/providers/litigation/assist";
import {
  lookupParcelBuildingFacts,
  ParcelProviderError,
  type ParcelBuildingFacts,
} from "@/lib/providers/parcel";
import {
  lookupSunbizStanding,
  SunbizProviderError,
} from "@/lib/providers/sunbiz/standing";
import { lookupSinkhole, SinkholeError } from "@/lib/sinkhole";
import { lookupTanks, TanksError } from "@/lib/tanks";
import { lookupWetlands, WetlandsError } from "@/lib/wetlands";
import { buildDocumentChecklist } from "@/lib/rules/checklist";
import {
  buildDbprFindings,
  mergeDbprFindings,
} from "@/lib/rules/dbpr-findings";
import {
  buildCcclFinding,
  buildContaminationFinding,
  buildSinkholeFinding,
  buildTanksFinding,
  buildWetlandsFinding,
  mergeEnvironmentalFindings,
} from "@/lib/rules/environmental-findings";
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
import type { Finding, Report } from "@/lib/types/report";

export type BuildParcelReportResult =
  | { ok: true; report: Report; warnings: string[] }
  | { ok: false; error: string };

function isParcelError(error: unknown): error is Error {
  return error instanceof ParcelProviderError;
}

function isDbprCondoError(error: unknown): error is Error {
  return error instanceof DbprCondoProviderError;
}

function isDbprSirsError(error: unknown): error is Error {
  return error instanceof DbprSirsProviderError;
}

function isFloodError(error: unknown): error is Error {
  return error instanceof FloodProviderError || error instanceof FemaError;
}

function isSunbizError(error: unknown): error is Error {
  return error instanceof SunbizProviderError;
}

function isContaminationError(error: unknown): error is Error {
  return error instanceof ContaminationError;
}

function isTanksError(error: unknown): error is Error {
  return error instanceof TanksError;
}

function isWetlandsError(error: unknown): error is Error {
  return error instanceof WetlandsError;
}

function isSinkholeError(error: unknown): error is Error {
  return error instanceof SinkholeError;
}

function isCcclError(error: unknown): error is Error {
  return error instanceof CcclError;
}

function emptyParcelFacts(retrievedAt: string): ParcelBuildingFacts {
  return {
    parcelId: "unknown",
    physicalAddress: null,
    city: null,
    county: null,
    yearBuilt: null,
    effectiveYearBuilt: null,
    stories: null,
    dorUseCode: null,
    dorUseLabel: null,
    isCondo: null,
    assessedValue: null,
    lastSalePrice: null,
    lastSaleYear: null,
    lastSaleMonth: null,
    landSqFt: null,
    retrievedAt,
    source: "Florida DOR Statewide Cadastral",
    sourceUrl:
      "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer",
  };
}

function unknownCondoResult(retrievedAt: string): DbprCondoLookupResult {
  return {
    status: "unknown",
    match: null,
    ambiguous: false,
    candidatesConsidered: 0,
    regionLoaded: false,
    snapshotAsOf: null,
    source: DBPR_CONDO_SOURCE,
    sourceUrl: DBPR_CONDO_SOURCE_URL,
    retrievedAt,
  };
}

function unknownSirsResult(retrievedAt: string): SirsLookupResult {
  return {
    status: "unknown",
    match: null,
    ambiguous: false,
    snapshotLoaded: false,
    snapshotAsOf: null,
    source: DBPR_SIRS_SOURCE,
    sourceUrl: DBPR_SIRS_SOURCE_URL,
    retrievedAt,
  };
}

async function assembleParcelReport(
  address: string,
): Promise<{ report: Report; warnings: string[] }> {
  const warnings: string[] = [];
  const geo = await geocodeAddress(address);
  assertFloridaScreeningTarget({
    matchedAddress: geo.address,
    lat: geo.lat,
    lon: geo.lon,
  });

  const parcelResult = await softLookup(
    () => lookupParcelBuildingFacts(geo.lat, geo.lon),
    isParcelError,
    "Parcel data could not be retrieved for this location.",
  );
  const facts = parcelResult.ok
    ? parcelResult.value
    : emptyParcelFacts(new Date().toISOString());
  if (!parcelResult.ok) warnings.push(parcelResult.error);

  // Prefer the geocoded / requested street address for DBPR matching.
  // Parcel centroids can land in an adjacent project (e.g. 90 vs 40 Alton).
  let condoResult = await softLookup(
    () =>
      lookupDbprCondoProject({
        address: geo.address,
        county: facts.county,
      }),
    isDbprCondoError,
    "DBPR condo registry data could not be retrieved for this address.",
  );

  if (
    condoResult.ok &&
    condoResult.value.status !== "found" &&
    facts.physicalAddress &&
    facts.physicalAddress.trim().toUpperCase() !==
      geo.address.trim().toUpperCase()
  ) {
    const fallback = await softLookup(
      () =>
        lookupDbprCondoProject({
          address: facts.physicalAddress!,
          county: facts.county,
        }),
      isDbprCondoError,
      "DBPR condo registry data could not be retrieved for this address.",
    );
    if (fallback.ok && fallback.value.status === "found") {
      condoResult = fallback;
    } else if (!fallback.ok) {
      warnings.push(fallback.error);
    }
  } else if (!condoResult.ok) {
    warnings.push(condoResult.error);
  }

  const condo = condoResult.ok
    ? condoResult.value
    : unknownCondoResult(new Date().toISOString());

  const [
    sirsResult,
    floodResult,
    contaminationResult,
    tanksResult,
    wetlandsResult,
    sinkholeResult,
    ccclResult,
  ] = await Promise.all([
    softLookup(
      () =>
        lookupSirsFiling({
          projectNumber: condo.match?.projectNumber ?? null,
          associationName:
            condo.match?.managingEntityName ?? condo.match?.condoName ?? null,
          city: facts.city,
          county: facts.county ?? condo.match?.county ?? null,
        }),
      isDbprSirsError,
      "DBPR SIRS filing data could not be retrieved for this project.",
    ),
    softLookup(
      () =>
        lookupFloodForReport({
          lat: geo.lat,
          lon: geo.lon,
          city: facts.city,
          county: facts.county,
        }),
      isFloodError,
      "Flood hazard data could not be retrieved for this location.",
    ),
    softLookup(
      () => lookupContamination(geo.lat, geo.lon),
      isContaminationError,
      "Cleanup / brownfield data could not be retrieved for this location.",
    ),
    softLookup(
      () => lookupTanks(geo.lat, geo.lon),
      isTanksError,
      "Storage tank data could not be retrieved for this location.",
    ),
    softLookup(
      () => lookupWetlands(geo.lat, geo.lon),
      isWetlandsError,
      "Wetlands data could not be retrieved for this location.",
    ),
    softLookup(
      () => lookupSinkhole(geo.lat, geo.lon),
      isSinkholeError,
      "Sinkhole / subsidence data could not be retrieved for this location.",
    ),
    softLookup(
      () => lookupCccl(geo.lat, geo.lon),
      isCcclError,
      "Coastal Construction Control Line data could not be retrieved for this location.",
    ),
  ]);

  if (!sirsResult.ok) warnings.push(sirsResult.error);
  if (!floodResult.ok) warnings.push(floodResult.error);
  if (!contaminationResult.ok) warnings.push(contaminationResult.error);
  if (!tanksResult.ok) warnings.push(tanksResult.error);
  if (!wetlandsResult.ok) warnings.push(wetlandsResult.error);
  if (!sinkholeResult.ok) warnings.push(sinkholeResult.error);
  if (!ccclResult.ok) warnings.push(ccclResult.error);

  const sirs = sirsResult.ok
    ? sirsResult.value
    : unknownSirsResult(new Date().toISOString());

  const sunbizResult = softSync(
    () =>
      lookupSunbizStanding({
        entityName: condo.match?.managingEntityName ?? null,
        fallbackName: condo.match?.condoName ?? null,
      }),
    isSunbizError,
    "Sunbiz standing data could not be retrieved for this association.",
  );
  if (!sunbizResult.ok) warnings.push(sunbizResult.error);

  const litigationAssist = buildLitigationAssist({
    county: facts.county ?? condo.match?.county ?? null,
    managingEntityName: condo.match?.managingEntityName ?? null,
    condoName: condo.match?.condoName ?? null,
    associationName: condo.match?.managingEntityName ?? null,
  });

  const parcelFindings = buildParcelFindings(facts);
  const dbprFindings = buildDbprFindings(condo, sirs);
  const sunbizFinding = sunbizResult.ok
    ? buildSunbizStandingFinding(sunbizResult.value)
    : null;
  const floodFinding = floodResult.ok
    ? buildFloodFinding(floodResult.value)
    : null;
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

  let findings: Finding[] = mergeParcelFindings(
    buildSkeletonFindings(facts.retrievedAt),
    parcelFindings,
  );
  findings = mergeDbprFindings(findings, dbprFindings);
  findings = mergeMilestoneFinding(findings, milestone);
  if (sunbizFinding) {
    findings = mergeSunbizFinding(findings, sunbizFinding);
  }
  if (floodFinding) {
    findings = mergeFloodFinding(findings, floodFinding);
  }
  findings = mergeLitigationFinding(findings, litigationFinding);

  const environmentalFindings: Finding[] = [];
  if (contaminationResult.ok) {
    environmentalFindings.push(
      buildContaminationFinding(contaminationResult.value),
    );
  }
  if (tanksResult.ok) {
    environmentalFindings.push(buildTanksFinding(tanksResult.value));
  }
  if (wetlandsResult.ok) {
    environmentalFindings.push(buildWetlandsFinding(wetlandsResult.value));
  }
  if (sinkholeResult.ok) {
    environmentalFindings.push(buildSinkholeFinding(sinkholeResult.value));
  }
  if (ccclResult.ok) {
    environmentalFindings.push(buildCcclFinding(ccclResult.value));
  }
  if (environmentalFindings.length > 0) {
    findings = mergeEnvironmentalFindings(findings, environmentalFindings);
  }

  const checklist = buildDocumentChecklist(findings);
  const scored = evaluateScreeningOutcome(findings);

  return {
    warnings,
    report: {
      address: geo.address,
      findings,
      outcome: scored.outcome,
      outcomeReasons: scored.reasons,
      checklist,
    },
  };
}

/**
 * Geocode an address, load DOR parcel facts + DBPR condo/SIRS + Sunbiz +
 * FEMA flood / OpenFEMA community context + litigation clerk assist links +
 * collapsed environmental context (contamination, tanks, wetlands, sinkhole, CCCL),
 * build the document checklist, and score continue / hold / pass.
 *
 * Guardrails: address length, Florida-only gate, per-provider soft-fail,
 * and a wall-clock deadline. Soft failures leave findings unknown — never safe.
 * Environmental findings are supplemental and do not alone force Hold/Pass.
 */
export async function buildParcelReport(
  address: string,
  options: { deadlineMs?: number } = {},
): Promise<BuildParcelReportResult> {
  try {
    const normalized = normalizeAddressInput(address);
    const assembled = await withDeadline(
      assembleParcelReport(normalized),
      options.deadlineMs ?? DEFAULT_REPORT_DEADLINE_MS,
    );
    return { ok: true, report: assembled.report, warnings: assembled.warnings };
  } catch (error) {
    if (
      error instanceof AddressGuardError ||
      error instanceof FloridaGuardError ||
      error instanceof GeocodeError ||
      error instanceof DeadlineError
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
