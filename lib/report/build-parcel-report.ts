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
import {
  EvacError,
  lookupEvacuationZone,
  lookupEvacuationZonePolygon,
} from "@/lib/evac";
import { FemaError, lookupFloodZonePolygon } from "@/lib/fema";
import { lookupWindDesign, WindError } from "@/lib/wind";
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
import { buildDocumentAssist } from "@/lib/providers/documents/assist";
import { buildLitigationAssist } from "@/lib/providers/litigation/assist";
import {
  lookupParcelBuildingFacts,
  lookupParcelPolygon,
  ParcelProviderError,
  type ParcelBuildingFacts,
} from "@/lib/providers/parcel";
import {
  lookupSunbizStanding,
  SunbizProviderError,
} from "@/lib/providers/sunbiz/standing";
import { lookupSinkhole, SinkholeError } from "@/lib/sinkhole";
import { lookupTanks, TanksError } from "@/lib/tanks";
import {
  lookupWetlandPolygon,
  lookupWetlands,
  WetlandsError,
} from "@/lib/wetlands";
import { buildDocumentChecklist } from "@/lib/rules/checklist";
import { applyEvidenceGuards } from "@/lib/rules/evidence";
import { buildReportGeocode } from "@/lib/report/geocode-match";
import { resolveStories } from "@/lib/rules/stories";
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
  unknownEnvironmentalFinding,
  type EnvironmentalFindingKey,
} from "@/lib/rules/environmental-findings";
import {
  buildFloodFinding,
  mergeFloodFinding,
} from "@/lib/rules/flood-findings";
import {
  buildEvacuationFinding,
  mergeEvacuationFinding,
  unknownEvacuationFinding,
} from "@/lib/rules/evac-findings";
import {
  buildWindFinding,
  mergeWindFinding,
  unknownWindFinding,
} from "@/lib/rules/wind-findings";
import {
  buildDocumentAssistFindings,
  mergeDocumentAssistFindings,
} from "@/lib/rules/document-findings";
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
import {
  EMPTY_SNAPSHOTS,
  finalizeReportAudit,
} from "@/lib/report/audit-trail";
import { applySnapshotFreshnessGate } from "@/lib/report/snapshot-freshness";
import type {
  Finding,
  Report,
  ReportDataSnapshots,
} from "@/lib/types/report";

export type BuildParcelReportResult =
  | { ok: true; report: Report; warnings: string[] }
  | { ok: false; error: string };

/** Per-lookup wall-clock for supplemental GIS (outside the core 45s race). */
export const ENV_LOOKUP_TIMEOUT_MS = 12_000;

export type BuildParcelReportOptions = {
  /** Core assembly deadline (geo → parcel → condo → SIRS → flood → score). */
  deadlineMs?: number;
  /** Per environmental lookup timeout (default 12s). */
  envLookupTimeoutMs?: number;
};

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
    matchedBy: null,
    ambiguous: false,
    snapshotLoaded: false,
    snapshotAsOf: null,
    source: DBPR_SIRS_SOURCE,
    sourceUrl: DBPR_SIRS_SOURCE_URL,
    retrievedAt,
  };
}

type EnvLayerLoad = {
  key: EnvironmentalFindingKey;
  finding: Finding;
  warning: string | null;
};

async function runEnvLayer<T>(input: {
  key: EnvironmentalFindingKey;
  run: () => Promise<T>;
  isExpectedError: (error: unknown) => error is Error;
  warningMessage: string;
  toFinding: (value: T) => Finding;
  timeoutMs: number;
}): Promise<EnvLayerLoad> {
  const retrievedAt = new Date().toISOString();
  try {
    const value = await withDeadline(
      input.run(),
      input.timeoutMs,
      "timed out",
    );
    return {
      key: input.key,
      finding: input.toFinding(value),
      warning: null,
    };
  } catch (error) {
    const reason =
      error instanceof DeadlineError ? "timed out" : "service unavailable";
    const warning =
      error instanceof DeadlineError
        ? `${input.warningMessage} (timed out)`
        : input.isExpectedError(error)
          ? error.message
          : input.warningMessage;
    return {
      key: input.key,
      finding: unknownEnvironmentalFinding(input.key, reason, retrievedAt),
      warning,
    };
  }
}

/**
 * Supplemental environmental lookups — never throw.
 * Each layer has its own timeout; failures become unknown findings + warnings.
 */
export async function loadEnvironmentalContext(
  lat: number,
  lon: number,
  timeoutMs: number = ENV_LOOKUP_TIMEOUT_MS,
): Promise<{ findings: Finding[]; warnings: string[] }> {
  const keys: EnvironmentalFindingKey[] = [
    "nearby_contamination",
    "storage_tanks",
    "wetlands",
    "sinkhole_hazard",
    "cccl_proximity",
  ];

  const settled = await Promise.allSettled([
    runEnvLayer({
      key: "nearby_contamination",
      run: () => lookupContamination(lat, lon),
      isExpectedError: isContaminationError,
      warningMessage:
        "Cleanup / brownfield data could not be retrieved for this location.",
      toFinding: buildContaminationFinding,
      timeoutMs,
    }),
    runEnvLayer({
      key: "storage_tanks",
      run: () => lookupTanks(lat, lon),
      isExpectedError: isTanksError,
      warningMessage:
        "Storage tank data could not be retrieved for this location.",
      toFinding: buildTanksFinding,
      timeoutMs,
    }),
    runEnvLayer({
      key: "wetlands",
      run: () => lookupWetlands(lat, lon),
      isExpectedError: isWetlandsError,
      warningMessage:
        "Wetlands data could not be retrieved for this location.",
      toFinding: buildWetlandsFinding,
      timeoutMs,
    }),
    runEnvLayer({
      key: "sinkhole_hazard",
      run: () => lookupSinkhole(lat, lon),
      isExpectedError: isSinkholeError,
      warningMessage:
        "Sinkhole / subsidence data could not be retrieved for this location.",
      toFinding: buildSinkholeFinding,
      timeoutMs,
    }),
    runEnvLayer({
      key: "cccl_proximity",
      run: () => lookupCccl(lat, lon),
      isExpectedError: isCcclError,
      warningMessage:
        "Coastal Construction Control Line data could not be retrieved for this location.",
      toFinding: buildCcclFinding,
      timeoutMs,
    }),
  ]);

  const findings: Finding[] = [];
  const warnings: string[] = [];
  const retrievedAt = new Date().toISOString();

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    const result = settled[i]!;
    if (result.status === "fulfilled") {
      findings.push(result.value.finding);
      if (result.value.warning) warnings.push(result.value.warning);
      continue;
    }
    // Defensive: runEnvLayer should not reject; still emit unknown.
    warnings.push(`Environmental layer ${key} failed unexpectedly.`);
    findings.push(
      unknownEnvironmentalFinding(key, "service unavailable", retrievedAt),
    );
  }

  return { findings, warnings };
}

/**
 * Storm context (evac + wind) outside the core deadline race.
 * Each lookup is capped; failures become unknown findings (never omit, never safe).
 */
async function loadStormContext(
  lat: number,
  lon: number,
  timeoutMs: number,
): Promise<{ findings: Finding[]; warnings: string[] }> {
  const retrievedAt = new Date().toISOString();
  const [evacSettled, windSettled] = await Promise.all([
    softLookup(
      () =>
        withDeadline(
          lookupEvacuationZone(lat, lon, timeoutMs),
          timeoutMs,
          "Hurricane evacuation zone lookup timed out.",
        ),
      (error): error is Error =>
        error instanceof EvacError || error instanceof DeadlineError,
      "Hurricane evacuation zone data could not be retrieved for this location.",
    ),
    softLookup(
      () =>
        withDeadline(
          lookupWindDesign(lat, lon, timeoutMs),
          timeoutMs,
          "Wind design / HVHZ lookup timed out.",
        ),
      (error): error is Error =>
        error instanceof WindError || error instanceof DeadlineError,
      "Wind design / HVHZ data could not be retrieved for this location.",
    ),
  ]);

  const findings: Finding[] = [];
  const warnings: string[] = [];

  if (evacSettled.ok) {
    findings.push(buildEvacuationFinding(evacSettled.value));
  } else {
    warnings.push(evacSettled.error);
    findings.push(unknownEvacuationFinding(retrievedAt));
  }

  if (windSettled.ok) {
    findings.push(buildWindFinding(windSettled.value));
  } else {
    warnings.push(windSettled.error);
    findings.push(unknownWindFinding(retrievedAt));
  }

  return { findings, warnings };
}

type CoreAssembly = {
  lat: number;
  lon: number;
  warnings: string[];
  report: Report;
  snapshots: ReportDataSnapshots;
};

/**
 * Core screening path only (no environmental GIS).
 * Starts `onGeocoded` as soon as coordinates are known so callers can overlap env work.
 */
async function assembleCoreParcelReport(
  address: string,
  onGeocoded?: (lat: number, lon: number) => void,
): Promise<CoreAssembly> {
  const warnings: string[] = [];
  const geo = await geocodeAddress(address);
  assertFloridaScreeningTarget({
    matchedAddress: geo.address,
    lat: geo.lat,
    lon: geo.lon,
  });
  onGeocoded?.(geo.lat, geo.lon);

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

  const [sirsResult, floodResult] = await Promise.all([
    softLookup(
      () =>
        lookupSirsFiling({
          projectNumber: condo.match?.projectNumber ?? null,
          associationName:
            condo.match?.managingEntityName ?? condo.match?.condoName ?? null,
          alternateNames: [
            condo.match?.condoName,
            condo.match?.managingEntityName,
          ],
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
  ]);

  if (!sirsResult.ok) warnings.push(sirsResult.error);
  if (!floodResult.ok) warnings.push(floodResult.error);

  // Best-effort map overlays — never fail the core report.
  // Evac / wind *attribute* findings load outside the core deadline (see loadStormContext).
  const [floodZoneGeometry, parcelGeometry, evacZoneGeometry, wetlandGeometry] =
    await Promise.all([
      floodResult.ok && floodResult.value.status === "found"
        ? lookupFloodZonePolygon(geo.lat, geo.lon)
        : Promise.resolve(null),
      lookupParcelPolygon(geo.lat, geo.lon),
      lookupEvacuationZonePolygon(geo.lat, geo.lon),
      lookupWetlandPolygon(geo.lat, geo.lon),
    ]);

  const sirs = sirsResult.ok
    ? sirsResult.value
    : unknownSirsResult(new Date().toISOString());

  const sunbizResult = softSync(
    () =>
      lookupSunbizStanding({
        entityName: condo.match?.managingEntityName ?? null,
        fallbackName: condo.match?.condoName ?? null,
        alternateNames: [
          condo.match?.condoName,
          condo.match?.managingEntityName,
        ],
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
  const documentAssist = buildDocumentAssist({
    managingEntityName: condo.match?.managingEntityName ?? null,
    condoName: condo.match?.condoName ?? null,
  });

  const parcelFindings = buildParcelFindings(facts);
  const dbprFindings = buildDbprFindings(condo, sirs);
  const storiesResolved = resolveStories({
    parcelStories: facts.stories,
    parcelSource: facts.source,
    parcelSourceUrl: facts.sourceUrl,
    retrievedAt: facts.retrievedAt,
    sirs,
  });
  // Prefer SIRS-derived / resolved stories over the cadastral unknown stub.
  const parcelFindingsWithStories = parcelFindings.map((f) =>
    f.key === "stories" ? storiesResolved.finding : f,
  );
  const sunbizFinding = sunbizResult.ok
    ? buildSunbizStandingFinding(sunbizResult.value)
    : null;
  const floodFinding = floodResult.ok
    ? buildFloodFinding(floodResult.value)
    : null;
  const litigationFinding = buildLitigationFinding(litigationAssist);
  const documentFindings = buildDocumentAssistFindings(documentAssist);
  const isCondoOrCoop =
    facts.isCondo === true || condo.status === "found"
      ? true
      : facts.isCondo === false && condo.status === "not_found"
        ? false
        : facts.isCondo;

  const milestone = buildMilestoneFinding({
    yearBuilt: facts.yearBuilt,
    declarationYear: parseDeclarationYear(condo.match?.recordedDate),
    storiesAtLeastThree: storiesResolved.storiesAtLeastThree,
    isCondoOrCoop,
    retrievedAt: facts.retrievedAt,
  });

  let findings: Finding[] = mergeParcelFindings(
    buildSkeletonFindings(facts.retrievedAt),
    parcelFindingsWithStories,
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
  findings = mergeDocumentAssistFindings(findings, documentFindings);
  findings = applyEvidenceGuards(findings);

  const checklist = buildDocumentChecklist(findings);
  const snapshots: ReportDataSnapshots = {
    dbprCondo: condo.snapshotAsOf,
    dbprSirs: sirs.snapshotAsOf,
    sunbiz: sunbizResult.ok ? sunbizResult.value.snapshotAsOf : null,
  };
  const scored = applySnapshotFreshnessGate(
    evaluateScreeningOutcome(findings),
    snapshots,
  );
  const auditFields = finalizeReportAudit({
    address: geo.address,
    findings,
    outcome: scored.outcome,
    outcomeReasons: scored.reasons,
    whyOutcome: scored.triggers,
    snapshots,
  });

  return {
    lat: geo.lat,
    lon: geo.lon,
    warnings,
    snapshots,
    report: {
      address: geo.address,
      findings,
      outcome: scored.outcome,
      outcomeReasons: scored.reasons,
      checklist,
      geocode: buildReportGeocode(address, geo.address),
      location: { lat: geo.lat, lon: geo.lon },
      floodZoneGeometry,
      parcelGeometry,
      evacZoneGeometry,
      wetlandGeometry,
      ...auditFields,
    },
  };
}

/**
 * Geocode an address, load DOR parcel facts + DBPR condo/SIRS + Sunbiz +
 * FEMA flood / OpenFEMA community context + FDEM evacuation zone +
 * FBC/ASCE wind design + litigation clerk assist links +
 * document-request assist (assessments / dues / master insurance) +
 * collapsed environmental context (contamination, tanks, wetlands, sinkhole, CCCL),
 * build the document checklist, and score continue / hold / pass.
 *
 * Guardrails: address length, Florida-only gate, per-provider soft-fail,
 * and a wall-clock deadline on the **core** path only. Environmental GIS and
 * storm context (evac / wind) run outside that race with a shorter per-lookup
 * timeout; failures become unknown findings (never omit, never safe) and
 * cannot abort the report or PDF.
 */
export async function buildParcelReport(
  address: string,
  options: BuildParcelReportOptions = {},
): Promise<BuildParcelReportResult> {
  try {
    const normalized = normalizeAddressInput(address);
    const deadlineMs = options.deadlineMs ?? DEFAULT_REPORT_DEADLINE_MS;
    const envLookupTimeoutMs =
      options.envLookupTimeoutMs ?? ENV_LOOKUP_TIMEOUT_MS;

    let envPromise: Promise<{ findings: Finding[]; warnings: string[] }> | null =
      null;
    let stormPromise: Promise<{
      findings: Finding[];
      warnings: string[];
    }> | null = null;

    const core = await withDeadline(
      assembleCoreParcelReport(normalized, (lat, lon) => {
        envPromise = loadEnvironmentalContext(lat, lon, envLookupTimeoutMs);
        stormPromise = loadStormContext(lat, lon, envLookupTimeoutMs);
      }),
      deadlineMs,
    );

    // Env + storm run outside the core deadline race (started at geocode when possible).
    const [envResult, stormResult] = await Promise.all([
      envPromise ??
        loadEnvironmentalContext(core.lat, core.lon, envLookupTimeoutMs),
      stormPromise ?? loadStormContext(core.lat, core.lon, envLookupTimeoutMs),
    ]);

    let findings = mergeEnvironmentalFindings(
      core.report.findings,
      envResult.findings,
    );
    for (const finding of stormResult.findings) {
      if (finding.key === "evacuation_zone") {
        findings = mergeEvacuationFinding(findings, finding);
      } else if (finding.key === "wind_design") {
        findings = mergeWindFinding(findings, finding);
      }
    }
    findings = applyEvidenceGuards(findings);
    const checklist = buildDocumentChecklist(findings);
    const snapshots = core.snapshots ?? EMPTY_SNAPSHOTS;
    const scored = applySnapshotFreshnessGate(
      evaluateScreeningOutcome(findings),
      snapshots,
    );
    const auditFields = finalizeReportAudit({
      address: core.report.address,
      findings,
      outcome: scored.outcome,
      outcomeReasons: scored.reasons,
      whyOutcome: scored.triggers,
      snapshots,
    });

    return {
      ok: true,
      warnings: [
        ...core.warnings,
        ...envResult.warnings,
        ...stormResult.warnings,
      ],
      report: {
        ...core.report,
        findings,
        checklist,
        outcome: scored.outcome,
        outcomeReasons: scored.reasons,
        ...auditFields,
      },
    };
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
