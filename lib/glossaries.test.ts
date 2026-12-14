import { describe, expect, it } from "vitest";
import {
  floodZoneNote,
  fluccsLevel1Note,
  surgeCategoryNote,
} from "./glossaries";
import { buildRiskSummary } from "./risk-summary";
import type { CheckSuccess } from "@/app/api/check/route";

describe("glossaries", () => {
  it("explains common flood zones", () => {
    expect(floodZoneNote("AE")).toMatch(/high-risk/i);
    expect(floodZoneNote("X")).toMatch(/outside the high-risk/i);
    expect(floodZoneNote("VE")).toMatch(/wave/i);
  });

  it("explains surge categories", () => {
    expect(surgeCategoryNote("1")).toMatch(/most frequently/i);
    expect(surgeCategoryNote("5")).toMatch(/least frequently/i);
    expect(surgeCategoryNote(null)).toBeNull();
  });

  it("explains FLUCCS level 1 codes", () => {
    expect(fluccsLevel1Note("1000")).toMatch(/urban/i);
    expect(fluccsLevel1Note("6000")).toMatch(/wetland/i);
  });
});

describe("risk summary", () => {
  it("flags SFHA and surge attention items", () => {
    const result = {
      address: "Test",
      lat: 1,
      lon: 2,
      floodZone: "AE",
      inSpecialFloodHazardArea: true,
      source: "FEMA National Flood Hazard Layer",
      retrievedAt: new Date().toISOString(),
      parcel: null,
      parcelError: null,
      evacuation: {
        inEvacuationZone: true,
        zone: "A",
        county: "Miami-Dade",
        region: "7",
        orderStatus: null,
        source: "Florida Know Your Zone (FDEM)",
        retrievedAt: new Date().toISOString(),
      },
      evacuationError: null,
      wind: null,
      windError: null,
      contamination: null,
      contaminationError: null,
      sinkhole: null,
      sinkholeError: null,
      wetlands: null,
      wetlandsError: null,
      cccl: null,
      ccclError: null,
      surge: {
        inStormSurgeZone: true,
        category: "3",
        categoryLabel: "Category 3 (SLOSH MOM)",
        county: "Miami-Dade",
        region: "7",
        countyZoneId: "MIAMI-DADE_3",
        source: "FDEM / RPC Storm Surge Zones (SLOSH MOM)",
        retrievedAt: new Date().toISOString(),
      },
      surgeError: null,
      landUse: null,
      landUseError: null,
      seaLevelRise: null,
      seaLevelRiseError: null,
      conservation: null,
      conservationError: null,
      ofw: null,
      ofwError: null,
      erp: null,
      erpError: null,
      tanks: null,
      tanksError: null,
      hazwaste: null,
      hazwasteError: null,
      icr: null,
      icrError: null,
      impaired: null,
      impairedError: null,
      uic: null,
      uicError: null,
      wafr: null,
      wafrError: null,
      pws: null,
      pwsError: null,
      aquatic: null,
      aquaticError: null,
      septic: null,
      septicError: null,
      bmap: null,
      bmapError: null,
      mitigation: null,
      mitigationError: null,
      nnc: null,
      nncError: null,
      aquifer: null,
      aquiferError: null,
      arms: null,
      armsError: null,
      cleanMarina: null,
      cleanMarinaError: null,
    } as CheckSuccess;

    const items = buildRiskSummary(result);
    expect(items.find((item) => item.id === "flood")?.tone).toBe("attention");
    expect(items.find((item) => item.id === "evac")?.tone).toBe("attention");
    expect(items.find((item) => item.id === "surge")?.detail).toMatch(
      /Category 3/i,
    );
  });
});
