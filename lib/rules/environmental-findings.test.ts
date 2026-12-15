import { describe, expect, it } from "vitest";
import {
  buildCcclFinding,
  buildContaminationFinding,
  buildSinkholeFinding,
  buildTanksFinding,
  buildWetlandsFinding,
  ENV_DATA_UNAVAILABLE_LABEL,
  mergeEnvironmentalFindings,
  unknownEnvironmentalFinding,
} from "./environmental-findings";
import type { Finding } from "@/lib/types/report";

describe("environmental findings mappers", () => {
  it("marks brownfield in-site as watch, never invents safe wording", () => {
    const finding = buildContaminationFinding({
      searchRadiusMiles: 0.5,
      nearbyCount: 0,
      nearest: [],
      inBrownfieldSite: true,
      brownfieldSiteName: "Demo BF",
      brownfieldAreaName: null,
      source: "FDEP Open Data Cleanup / Brownfields",
      retrievedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(finding.category).toBe("environmental");
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("watch");
    expect(finding.value?.toLowerCase()).not.toMatch(/\b(safe|cleared)\b/);
  });

  it("returns not_found info when no tanks nearby", () => {
    const finding = buildTanksFinding({
      searchRadiusMiles: 0.5,
      nearbyFacilityCount: 0,
      nearestFacilities: [],
      nearbyDischargeCount: 0,
      nearestDischarges: [],
      source: "FDEP Storage Tank Contamination Monitoring (STCM)",
      retrievedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(finding.status).toBe("not_found");
    expect(finding.severity).toBe("info");
  });

  it("flags on-point wetlands as watch", () => {
    const finding = buildWetlandsFinding({
      searchRadiusMiles: 0.5,
      inWetland: true,
      wetlandType: "Estuarine",
      attribute: "E1UBL",
      acres: 12,
      nearbyCount: 1,
      nearest: [],
      source: "USFWS National Wetlands Inventory",
      retrievedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(finding.severity).toBe("watch");
    expect(finding.value).toContain("Estuarine");
  });

  it("summarizes sinkhole incidents without claiming clearance", () => {
    const finding = buildSinkholeFinding({
      searchRadiusMiles: 2,
      nearbyCount: 2,
      nearest: [
        {
          referenceNumber: "1",
          eventDate: null,
          verifiedSinkhole: "Yes",
          county: "Miami-Dade",
          city: null,
          lengthFt: null,
          widthFt: null,
          depthFt: null,
          distanceMiles: 0.4,
        },
      ],
      sinkholeTypeArea: null,
      sinkholeTypeSummary: null,
      sinkholeTypeDetail: null,
      source: "Florida Geological Survey (FDEP Open Data)",
      retrievedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("watch");
  });

  it("maps nearby CCCL distance", () => {
    const finding = buildCcclFinding({
      searchRadiusMiles: 1,
      nearCccl: true,
      nearestDistanceMiles: 0.1,
      county: "Miami-Dade",
      establishedYear: "1979",
      source: "FDEP Coastal Construction Control Line",
      retrievedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("watch");
    expect(finding.value).toContain("0.10 mi");
  });

  it("unknownEnvironmentalFinding is info unknown with unavailable label", () => {
    const finding = unknownEnvironmentalFinding(
      "wetlands",
      "timed out",
      "2026-01-01T00:00:00.000Z",
    );
    expect(finding.status).toBe("unknown");
    expect(finding.severity).toBe("info");
    expect(finding.category).toBe("environmental");
    expect(finding.value).toBe(
      `${ENV_DATA_UNAVAILABLE_LABEL} (timed out)`,
    );
    expect(finding.sourceUrl).toContain("wetlands");
    expect(finding.severity).not.toBe("red_flag");
  });

  it("mergeEnvironmentalFindings replaces prior env keys", () => {
    const prior: Finding[] = [
      {
        key: "flood_zone",
        label: "FEMA flood zone",
        category: "flood",
        status: "found",
        value: "AE",
        severity: "watch",
        source: "x",
        sourceUrl: "",
        retrievedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        key: "wetlands",
        label: "Wetlands (NWI)",
        category: "environmental",
        status: "unknown",
        value: null,
        severity: "info",
        source: "x",
        sourceUrl: "",
        retrievedAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    const next = buildWetlandsFinding({
      searchRadiusMiles: 0.5,
      inWetland: false,
      wetlandType: null,
      attribute: null,
      acres: null,
      nearbyCount: 0,
      nearest: [],
      source: "USFWS National Wetlands Inventory",
      retrievedAt: "2026-01-02T00:00:00.000Z",
    });
    const merged = mergeEnvironmentalFindings(prior, [next]);
    expect(merged).toHaveLength(2);
    expect(merged.find((f) => f.key === "wetlands")?.status).toBe("not_found");
    expect(merged.find((f) => f.key === "flood_zone")?.value).toBe("AE");
  });
});
