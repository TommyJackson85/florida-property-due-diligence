import { inflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContaminationError } from "@/lib/contamination";
import { TanksError } from "@/lib/tanks";
import { WetlandsError } from "@/lib/wetlands";
import { SinkholeError } from "@/lib/sinkhole";
import { CcclError } from "@/lib/cccl";
import {
  ENV_DATA_UNAVAILABLE_LABEL,
} from "@/lib/rules/environmental-findings";
import {
  FLOOD_NFHL_SOURCE,
  FLOOD_NFHL_SOURCE_URL,
  FLOOD_OPENFEMA_SOURCE,
  FLOOD_OPENFEMA_SOURCE_URL,
} from "@/lib/providers/flood";
import { DBPR_CONDO_SOURCE, DBPR_CONDO_SOURCE_URL } from "@/lib/providers/dbpr/condo-registry";
import { DBPR_SIRS_SOURCE, DBPR_SIRS_SOURCE_URL } from "@/lib/providers/dbpr/sirs";
import { SUNBIZ_SOURCE, SUNBIZ_SOURCE_URL } from "@/lib/providers/sunbiz/standing";

function pdfTextApprox(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  const binary = buf.toString("binary");
  const parts: string[] = [];
  let pos = 0;
  while (true) {
    const start = binary.indexOf("stream", pos);
    if (start < 0) break;
    let dataStart = start + "stream".length;
    if (binary[dataStart] === "\r") dataStart += 1;
    if (binary[dataStart] === "\n") dataStart += 1;
    const end = binary.indexOf("endstream", dataStart);
    if (end < 0) break;
    const chunk = buf.subarray(dataStart, end);
    try {
      const inflated = inflateSync(chunk).toString("latin1");
      parts.push(inflated);
      for (const match of inflated.matchAll(/<([0-9A-Fa-f]+)>/g)) {
        parts.push(Buffer.from(match[1]!, "hex").toString("latin1"));
      }
    } catch {
      /* not a flate stream */
    }
    pos = end + "endstream".length;
  }
  return parts.join("\n");
}

const retrievedAt = "2026-12-15T12:00:00.000Z";

const geocodeAddress = vi.fn();
const lookupParcelBuildingFacts = vi.fn();
const lookupDbprCondoProject = vi.fn();
const lookupSirsFiling = vi.fn();
const lookupFloodForReport = vi.fn();
const lookupSunbizStanding = vi.fn();
const lookupContamination = vi.fn();
const lookupTanks = vi.fn();
const lookupWetlands = vi.fn();
const lookupWetlandPolygon = vi.fn();
const lookupSinkhole = vi.fn();
const lookupCccl = vi.fn();

vi.mock("@/lib/geocode", () => ({
  GeocodeError: class GeocodeError extends Error {
    status: number;
    constructor(message: string, status = 400) {
      super(message);
      this.name = "GeocodeError";
      this.status = status;
    }
  },
  geocodeAddress: (...args: unknown[]) => geocodeAddress(...args),
}));

const lookupParcelPolygon = vi.fn();

vi.mock("@/lib/providers/parcel", () => ({
  ParcelProviderError: class ParcelProviderError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "ParcelProviderError";
    }
  },
  lookupParcelBuildingFacts: (...args: unknown[]) =>
    lookupParcelBuildingFacts(...args),
  lookupParcelPolygon: (...args: unknown[]) => lookupParcelPolygon(...args),
}));

vi.mock("@/lib/providers/dbpr/condo-registry", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/providers/dbpr/condo-registry")
  >();
  return {
    ...actual,
    lookupDbprCondoProject: (...args: unknown[]) =>
      lookupDbprCondoProject(...args),
  };
});

vi.mock("@/lib/providers/dbpr/sirs", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/providers/dbpr/sirs")>();
  return {
    ...actual,
    lookupSirsFiling: (...args: unknown[]) => lookupSirsFiling(...args),
  };
});

vi.mock("@/lib/providers/flood", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/providers/flood")>();
  return {
    ...actual,
    FloodProviderError: class FloodProviderError extends Error {
      constructor(message: string) {
        super(message);
        this.name = "FloodProviderError";
      }
    },
    lookupFloodForReport: (...args: unknown[]) => lookupFloodForReport(...args),
  };
});

vi.mock("@/lib/providers/sunbiz/standing", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/providers/sunbiz/standing")>();
  return {
    ...actual,
    lookupSunbizStanding: (...args: unknown[]) => lookupSunbizStanding(...args),
  };
});

vi.mock("@/lib/contamination", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/contamination")>();
  return {
    ...actual,
    lookupContamination: (...args: unknown[]) => lookupContamination(...args),
  };
});

vi.mock("@/lib/tanks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tanks")>();
  return {
    ...actual,
    lookupTanks: (...args: unknown[]) => lookupTanks(...args),
  };
});

vi.mock("@/lib/wetlands", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/wetlands")>();
  return {
    ...actual,
    lookupWetlands: (...args: unknown[]) => lookupWetlands(...args),
    lookupWetlandPolygon: (...args: unknown[]) => lookupWetlandPolygon(...args),
  };
});

vi.mock("@/lib/sinkhole", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sinkhole")>();
  return {
    ...actual,
    lookupSinkhole: (...args: unknown[]) => lookupSinkhole(...args),
  };
});

vi.mock("@/lib/cccl", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cccl")>();
  return {
    ...actual,
    lookupCccl: (...args: unknown[]) => lookupCccl(...args),
  };
});

const lookupFloodZonePolygon = vi.fn();
const lookupEvacuationZonePolygon = vi.fn();
const lookupEvacuationZone = vi.fn();
const lookupWindDesign = vi.fn();

vi.mock("@/lib/fema", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/fema")>();
  return {
    ...actual,
    lookupFloodZonePolygon: (...args: unknown[]) =>
      lookupFloodZonePolygon(...args),
  };
});

vi.mock("@/lib/evac", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/evac")>();
  return {
    ...actual,
    lookupEvacuationZone: (...args: unknown[]) => lookupEvacuationZone(...args),
    lookupEvacuationZonePolygon: (...args: unknown[]) =>
      lookupEvacuationZonePolygon(...args),
  };
});

vi.mock("@/lib/wind", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/wind")>();
  return {
    ...actual,
    lookupWindDesign: (...args: unknown[]) => lookupWindDesign(...args),
  };
});

import {
  buildParcelReport,
  ENV_LOOKUP_TIMEOUT_MS,
} from "./build-parcel-report";
import { renderReportPdf } from "./render-pdf";

const ENV_KEYS = [
  "nearby_contamination",
  "storage_tanks",
  "wetlands",
  "sinkhole_hazard",
  "cccl_proximity",
] as const;

function neverResolve<T>(): Promise<T> {
  return new Promise(() => {
    /* hang forever */
  });
}

function clearEnv(): void {
  const emptyContamination = {
    searchRadiusMiles: 0.5,
    nearbyCount: 0,
    nearest: [],
    inBrownfieldSite: false,
    brownfieldSiteName: null,
    brownfieldAreaName: null,
    source: "FDEP Open Data Cleanup / Brownfields",
    retrievedAt,
  };
  const emptyTanks = {
    searchRadiusMiles: 0.5,
    nearbyFacilityCount: 0,
    nearestFacilities: [],
    nearbyDischargeCount: 0,
    nearestDischarges: [],
    source: "FDEP Storage Tank Contamination Monitoring (STCM)",
    retrievedAt,
  };
  const emptyWetlands = {
    searchRadiusMiles: 0.5,
    inWetland: false,
    wetlandType: null,
    attribute: null,
    acres: null,
    nearbyCount: 0,
    nearest: [],
    source: "USFWS National Wetlands Inventory",
    retrievedAt,
  };
  const emptySinkhole = {
    searchRadiusMiles: 2,
    nearbyCount: 0,
    nearest: [],
    sinkholeTypeArea: null,
    sinkholeTypeSummary: null,
    sinkholeTypeDetail: null,
    source: "Florida Geological Survey (FDEP Open Data)",
    retrievedAt,
  };
  const emptyCccl = {
    searchRadiusMiles: 1,
    nearCccl: false,
    nearestDistanceMiles: null,
    county: null,
    establishedYear: null,
    source: "FDEP Coastal Construction Control Line",
    retrievedAt,
  };

  lookupContamination.mockResolvedValue(emptyContamination);
  lookupTanks.mockResolvedValue(emptyTanks);
  lookupWetlands.mockResolvedValue(emptyWetlands);
  lookupSinkhole.mockResolvedValue(emptySinkhole);
  lookupCccl.mockResolvedValue(emptyCccl);
}

function stubCoreHappyPath(): void {
  geocodeAddress.mockResolvedValue({
    address: "40 Alton Road, Miami Beach, FL 33139",
    lat: 25.7905,
    lon: -80.13,
  });

  lookupParcelBuildingFacts.mockResolvedValue({
    parcelId: "TEST-1",
    physicalAddress: "40 ALTON RD",
    city: "MIAMI BEACH",
    county: "Miami-Dade",
    yearBuilt: 2005,
    effectiveYearBuilt: 2005,
    stories: null,
    dorUseCode: "004",
    dorUseLabel: "Condominium",
    isCondo: true,
    assessedValue: 1,
    lastSalePrice: null,
    lastSaleYear: null,
    lastSaleMonth: null,
    landSqFt: null,
    source: "Florida DOR Statewide Cadastral",
    sourceUrl:
      "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer",
    retrievedAt,
  });

  lookupDbprCondoProject.mockResolvedValue({
    status: "found",
    match: {
      projectNumber: "PR1",
      fileNumber: null,
      condoName: "EXAMPLE CONDO",
      county: "Miami-Dade",
      streetCityStateZip: "40 ALTON RD MIAMI BEACH FL",
      units: 100,
      recordedDate: "01/01/2005",
      primaryStatus: "Approved / Recorded",
      secondaryStatus: null,
      managingEntityNumber: "N1",
      managingEntityName: "EXAMPLE ASSOCIATION INC",
      regionFile: "south",
    },
    ambiguous: false,
    candidatesConsidered: 1,
    regionLoaded: true,
    snapshotAsOf: retrievedAt,
    source: DBPR_CONDO_SOURCE,
    sourceUrl: DBPR_CONDO_SOURCE_URL,
    retrievedAt,
  });

  lookupSirsFiling.mockResolvedValue({
    status: "found",
    match: {
      projectNumber: "PR1",
      associationName: "EXAMPLE ASSOCIATION INC",
      projectName: "EXAMPLE CONDO",
      city: "MIAMI BEACH",
      county: "Miami-Dade",
      completedDate: null,
      listPeriod: "july_2025_onward",
      floors: null,
      constructionYear: null,
    },
    matchedBy: "project_number",
    ambiguous: false,
    snapshotLoaded: true,
    snapshotAsOf: retrievedAt,
    source: DBPR_SIRS_SOURCE,
    sourceUrl: DBPR_SIRS_SOURCE_URL,
    retrievedAt,
  });

  lookupFloodForReport.mockResolvedValue({
    status: "found",
    floodZone: "X",
    inSpecialFloodHazardArea: false,
    zoneNote: "outside SFHA",
    community: null,
    communityLookupNote: null,
    source: FLOOD_NFHL_SOURCE,
    sourceUrl: FLOOD_NFHL_SOURCE_URL,
    communitySource: FLOOD_OPENFEMA_SOURCE,
    communitySourceUrl: FLOOD_OPENFEMA_SOURCE_URL,
    communityEndpoint:
      "https://www.fema.gov/api/open/v1/NfipCommunityStatusBook",
    firmPanelEffectiveDate: null,
    retrievedAt,
  });

  lookupSunbizStanding.mockReturnValue({
    status: "found",
    match: {
      documentNumber: "N123",
      entityName: "EXAMPLE ASSOCIATION INC",
      status: "ACTIVE",
      filingType: "DOMNP",
      fileDate: "2005-01-01",
      lastTransactionDate: null,
      annualReports: [{ year: 2026, filed: "2026-01-01" }],
    },
    matchScore: 1,
    ambiguous: false,
    snapshotLoaded: true,
    snapshotAsOf: retrievedAt,
    queryName: "EXAMPLE ASSOCIATION INC",
    source: SUNBIZ_SOURCE,
    sourceUrl: SUNBIZ_SOURCE_URL,
    retrievedAt,
  });

  lookupEvacuationZone.mockResolvedValue({
    zone: "B",
    county: "Miami-Dade",
    region: "Southeast",
    orderStatus: "None",
    inEvacuationZone: true,
    source: "Florida Know Your Zone (FDEM)",
    retrievedAt,
  });

  lookupWindDesign.mockResolvedValue({
    county: "Miami-Dade",
    riskCategoryIIWindMph: 175,
    inHighVelocityHurricaneZone: true,
    inWindBorneDebrisRegion: true,
    method: "fbc-hvhz",
    source: "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
    retrievedAt,
  });
}

describe("buildParcelReport env isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubCoreHappyPath();
    clearEnv();
    lookupFloodZonePolygon.mockResolvedValue(null);
    lookupParcelPolygon.mockResolvedValue(null);
    lookupEvacuationZonePolygon.mockResolvedValue(null);
    lookupWetlandPolygon.mockResolvedValue(null);
  });

  it("attaches geocode location and optional map overlay geometries", async () => {
    const samplePoly = {
      type: "Polygon" as const,
      coordinates: [
        [
          [-80.14, 25.79],
          [-80.12, 25.79],
          [-80.12, 25.8],
          [-80.14, 25.8],
          [-80.14, 25.79],
        ],
      ],
    };
    lookupFloodZonePolygon.mockResolvedValue(samplePoly);
    lookupParcelPolygon.mockResolvedValue({
      type: "Polygon",
      coordinates: [
        [
          [-80.131, 25.79],
          [-80.129, 25.79],
          [-80.129, 25.791],
          [-80.131, 25.791],
          [-80.131, 25.79],
        ],
      ],
    });
    lookupEvacuationZonePolygon.mockResolvedValue(samplePoly);
    lookupWetlandPolygon.mockResolvedValue(samplePoly);

    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.location).toEqual({ lat: 25.7905, lon: -80.13 });
    expect(result.report.floodZoneGeometry?.type).toBe("Polygon");
    expect(result.report.parcelGeometry?.type).toBe("Polygon");
    expect(result.report.evacZoneGeometry?.type).toBe("Polygon");
    expect(result.report.wetlandGeometry?.type).toBe("Polygon");
  });

  it("infers ≥3 stories and a non-conditional milestone when SIRS is found", async () => {
    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stories = result.report.findings.find((f) => f.key === "stories");
    const milestone = result.report.findings.find(
      (f) => f.key === "milestone_inspection",
    );
    expect(stories?.status).toBe("found");
    expect(stories?.value?.toLowerCase()).toMatch(/at least 3|inferred/);
    expect(milestone?.status).toBe("found");
    expect(milestone?.value?.toLowerCase()).not.toMatch(/^if the building/);
  });

  it("keeps the report when map polygon lookups return null", async () => {
    lookupFloodZonePolygon.mockResolvedValue(null);
    lookupParcelPolygon.mockResolvedValue(null);
    lookupEvacuationZonePolygon.mockResolvedValue(null);
    lookupWetlandPolygon.mockResolvedValue(null);
    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.report.location).toBeTruthy();
    expect(result.report.floodZoneGeometry).toBeNull();
    expect(result.report.parcelGeometry).toBeNull();
    expect(result.report.evacZoneGeometry).toBeNull();
    expect(result.report.wetlandGeometry).toBeNull();
    expect(result.report.findings.some((f) => f.key === "flood_zone")).toBe(
      true,
    );
  });

  it("merges evacuation zone and wind design findings from soft lookups", async () => {
    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const evac = result.report.findings.find((f) => f.key === "evacuation_zone");
    const wind = result.report.findings.find((f) => f.key === "wind_design");
    expect(evac?.status).toBe("found");
    expect(evac?.value).toContain("Zone B");
    expect(wind?.status).toBe("found");
    expect(wind?.value).toContain("175 mph");
    expect(wind?.severity).toBe("watch");
  });

  it("keeps unknown storm findings when evac/wind soft-fail", async () => {
    const { EvacError } = await import("@/lib/evac");
    const { WindError } = await import("@/lib/wind");
    lookupEvacuationZone.mockRejectedValue(
      new EvacError("Hurricane evacuation zone data could not be retrieved."),
    );
    lookupWindDesign.mockRejectedValue(
      new WindError("Wind design / HVHZ data could not be retrieved."),
    );
    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.report.findings.find((f) => f.key === "evacuation_zone")?.status,
    ).toBe("unknown");
    expect(
      result.report.findings.find((f) => f.key === "wind_design")?.status,
    ).toBe("unknown");
    expect(result.warnings.some((w) => /evacuation zone/i.test(w))).toBe(true);
    expect(result.warnings.some((w) => /wind design/i.test(w))).toBe(true);
  });

  it("keeps the report when storm lookups hang past their deadline", async () => {
    lookupEvacuationZone.mockImplementation(() => neverResolve());
    lookupWindDesign.mockImplementation(() => neverResolve());
    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 80,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.report.findings.find((f) => f.key === "evacuation_zone")?.status,
    ).toBe("unknown");
    expect(
      result.report.findings.find((f) => f.key === "wind_design")?.status,
    ).toBe("unknown");
    expect(result.warnings.some((w) => /timed out|could not be retrieved/i.test(w))).toBe(
      true,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps core results when one env lookup hangs past its deadline", async () => {
    lookupContamination.mockImplementation(() => neverResolve());

    const started = Date.now();
    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 150,
      envLookupTimeoutMs: 80,
    });
    const elapsed = Date.now() - started;

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Env took longer than the core deadline; shared-deadline design would have failed closed.
    expect(elapsed).toBeGreaterThan(70);
    expect(elapsed).toBeLessThan(1_000);
    expect(result.report.outcome).toBeTruthy();
    expect(result.report.findings.some((f) => f.key === "flood_zone")).toBe(
      true,
    );
    expect(result.report.findings.some((f) => f.key === "sirs_filing")).toBe(
      true,
    );

    const contamination = result.report.findings.find(
      (f) => f.key === "nearby_contamination",
    );
    expect(contamination?.status).toBe("unknown");
    expect(contamination?.value).toContain(ENV_DATA_UNAVAILABLE_LABEL);
    expect(contamination?.value).toContain("timed out");
    expect(
      result.warnings.some((w) => /cleanup|brownfield|timed out/i.test(w)),
    ).toBe(true);

    // Other env layers still resolved cleanly.
    expect(
      result.report.findings.find((f) => f.key === "storage_tanks")?.status,
    ).toBe("not_found");
  });

  it("emits five unknown env findings when all env lookups reject", async () => {
    lookupContamination.mockRejectedValue(
      new ContaminationError("contamination down"),
    );
    lookupTanks.mockRejectedValue(new TanksError("tanks down"));
    lookupWetlands.mockRejectedValue(new WetlandsError("wetlands down"));
    lookupSinkhole.mockRejectedValue(new SinkholeError("sinkhole down"));
    lookupCccl.mockRejectedValue(new CcclError("cccl down"));

    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    for (const key of ENV_KEYS) {
      const finding = result.report.findings.find((f) => f.key === key);
      expect(finding?.status).toBe("unknown");
      expect(finding?.severity).toBe("info");
      expect(finding?.value).toContain(ENV_DATA_UNAVAILABLE_LABEL);
      expect(finding?.sourceUrl).toBeTruthy();
    }
    expect(result.warnings.length).toBeGreaterThanOrEqual(5);
  });

  it("keeps successful env findings and marks only the failed layer unknown", async () => {
    lookupWetlands.mockRejectedValue(new WetlandsError("wetlands unavailable"));

    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(
      result.report.findings.find((f) => f.key === "wetlands")?.status,
    ).toBe("unknown");
    expect(
      result.report.findings.find((f) => f.key === "nearby_contamination")
        ?.status,
    ).toBe("not_found");
    expect(
      result.report.findings.find((f) => f.key === "storage_tanks")?.status,
    ).toBe("not_found");
    expect(
      result.report.findings.find((f) => f.key === "sinkhole_hazard")?.status,
    ).toBe("not_found");
    expect(
      result.report.findings.find((f) => f.key === "cccl_proximity")?.status,
    ).toBe("not_found");
  });

  it("keeps the same outcome for env all-OK, all-unknown, and all-failed", async () => {
    const okResult = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(okResult.ok).toBe(true);
    if (!okResult.ok) return;

    lookupContamination.mockRejectedValue(
      new ContaminationError("contamination down"),
    );
    lookupTanks.mockRejectedValue(new TanksError("tanks down"));
    lookupWetlands.mockRejectedValue(new WetlandsError("wetlands down"));
    lookupSinkhole.mockRejectedValue(new SinkholeError("sinkhole down"));
    lookupCccl.mockRejectedValue(new CcclError("cccl down"));

    const failedResult = await buildParcelReport(
      "40 Alton Road, Miami Beach, FL",
      { deadlineMs: 2_000, envLookupTimeoutMs: 200 },
    );
    expect(failedResult.ok).toBe(true);
    if (!failedResult.ok) return;

    // "all-unknown" via hang → timeout (same unknown contract as reject).
    clearEnv();
    lookupContamination.mockImplementation(() => neverResolve());
    lookupTanks.mockImplementation(() => neverResolve());
    lookupWetlands.mockImplementation(() => neverResolve());
    lookupSinkhole.mockImplementation(() => neverResolve());
    lookupCccl.mockImplementation(() => neverResolve());

    const unknownResult = await buildParcelReport(
      "40 Alton Road, Miami Beach, FL",
      { deadlineMs: 2_000, envLookupTimeoutMs: 60 },
    );
    expect(unknownResult.ok).toBe(true);
    if (!unknownResult.ok) return;

    expect(failedResult.report.outcome).toBe(okResult.report.outcome);
    expect(unknownResult.report.outcome).toBe(okResult.report.outcome);
  });

  it("renders a PDF with unknown env findings labelled unavailable", async () => {
    lookupContamination.mockRejectedValue(
      new ContaminationError("contamination down"),
    );
    lookupTanks.mockRejectedValue(new TanksError("tanks down"));
    lookupWetlands.mockRejectedValue(new WetlandsError("wetlands down"));
    lookupSinkhole.mockRejectedValue(new SinkholeError("sinkhole down"));
    lookupCccl.mockRejectedValue(new CcclError("cccl down"));

    const result = await buildParcelReport("40 Alton Road, Miami Beach, FL", {
      deadlineMs: 2_000,
      envLookupTimeoutMs: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const bytes = await renderReportPdf(result.report, {
      generatedAt: retrievedAt,
    });
    expect(bytes.byteLength).toBeGreaterThan(500);

    const asText = pdfTextApprox(bytes);
    expect(asText).toContain(ENV_DATA_UNAVAILABLE_LABEL);
  });

  it("exports the 12s default env lookup timeout", () => {
    expect(ENV_LOOKUP_TIMEOUT_MS).toBe(12_000);
  });
});
