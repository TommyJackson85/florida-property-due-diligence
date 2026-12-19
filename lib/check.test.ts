import { describe, expect, it } from "vitest";
import { geocodeAddress, GeocodeError } from "./geocode";
import { lookupFloodHazard } from "./fema";
import { lookupParcel } from "./parcel";
import { lookupEvacuationZone, EvacError } from "./evac";
import { lookupWindDesign } from "./wind";
import { lookupContamination } from "./contamination";
import { lookupSinkhole } from "./sinkhole";
import { lookupWetlands } from "./wetlands";
import { lookupCccl } from "./cccl";
import { lookupStormSurge, SurgeError } from "./surge";
import { lookupLandUse } from "./landuse";
import { lookupSeaLevelRise } from "./slr";
import { lookupConservation } from "./conservation";
import { lookupOfw } from "./ofw";
import { lookupErp } from "./erp";
import { lookupTanks } from "./tanks";
import { lookupHazwaste } from "./hazwaste";
import { lookupIcr } from "./icr";
import { lookupImpairedWaters } from "./impaired";
import { lookupUic } from "./uic";
import { lookupWafr } from "./wafr";
import { lookupPws } from "./pws";

const KNOWN_FLORIDA_ADDRESS = "100 SE 2nd St, Miami, FL";

describe("address property check", () => {
  it("geocodes a known Florida address and returns core due-diligence layers", async () => {
    const geo = await geocodeAddress(KNOWN_FLORIDA_ADDRESS);

    expect(geo.lat).toBeTypeOf("number");
    expect(geo.lon).toBeTypeOf("number");
    expect(geo.address.toLowerCase()).toContain("miami");
    expect(geo.address.toUpperCase()).toContain("FL");

    const flood = await lookupFloodHazard(geo.lat, geo.lon);

    expect(flood.floodZone.length).toBeGreaterThan(0);
    expect(typeof flood.inSpecialFloodHazardArea).toBe("boolean");
    expect(flood.source).toBe("FEMA National Flood Hazard Layer");
    expect(Number.isNaN(Date.parse(flood.retrievedAt))).toBe(false);
    expect(
      flood.firmPanelEffectiveDate === null ||
        /^\d{4}-\d{2}-\d{2}$/.test(flood.firmPanelEffectiveDate),
    ).toBe(true);

    const parcel = await lookupParcel(geo.lat, geo.lon);

    expect(parcel.parcelId.length).toBeGreaterThan(0);
    expect(parcel.source).toBe("Florida DOR Statewide Cadastral");
    expect(Number.isNaN(Date.parse(parcel.retrievedAt))).toBe(false);
    expect(parcel.county).toBe("Miami-Dade");

    try {
      const evacuation = await lookupEvacuationZone(geo.lat, geo.lon);

      expect(evacuation.inEvacuationZone).toBe(true);
      expect(evacuation.zone).toBeTruthy();
      expect(evacuation.county?.toUpperCase()).toContain("MIAMI");
      expect(evacuation.source).toBe("Florida Know Your Zone (FDEM)");
      expect(Number.isNaN(Date.parse(evacuation.retrievedAt))).toBe(false);
    } catch (error) {
      // FDEM Know Your Zone occasionally 504s; the remaining layers still run.
      expect(error).toBeInstanceOf(EvacError);
    }

    const wind = await lookupWindDesign(geo.lat, geo.lon);

    expect(wind.inHighVelocityHurricaneZone).toBe(true);
    expect(wind.inWindBorneDebrisRegion).toBe(true);
    expect(wind.riskCategoryIIWindMph).toBe(175);
    expect(wind.method).toBe("fbc-hvhz");
    expect(wind.county).toBe("Miami-Dade");
    expect(wind.source).toBe(
      "Florida Building Code / ASCE 7-22 wind contours (FGDL)",
    );
    expect(Number.isNaN(Date.parse(wind.retrievedAt))).toBe(false);

    const contamination = await lookupContamination(geo.lat, geo.lon);

    expect(contamination.searchRadiusMiles).toBe(0.5);
    expect(contamination.nearbyCount).toBeGreaterThan(0);
    expect(contamination.nearest.length).toBeGreaterThan(0);
    expect(contamination.nearest.length).toBeLessThanOrEqual(5);
    expect(contamination.nearbyCount).toBeGreaterThanOrEqual(
      contamination.nearest.length,
    );
    expect(contamination.nearest[0]?.name.length).toBeGreaterThan(0);
    expect(contamination.nearest[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(typeof contamination.inBrownfieldSite).toBe("boolean");
    expect(contamination.source).toBe("FDEP Open Data Cleanup / Brownfields");
    expect(Number.isNaN(Date.parse(contamination.retrievedAt))).toBe(false);

    const sinkhole = await lookupSinkhole(geo.lat, geo.lon);

    expect(sinkhole.searchRadiusMiles).toBe(2);
    expect(Array.isArray(sinkhole.nearest)).toBe(true);
    expect(sinkhole.nearest.length).toBeLessThanOrEqual(5);
    expect(sinkhole.nearbyCount).toBeGreaterThanOrEqual(sinkhole.nearest.length);
    expect(sinkhole.sinkholeTypeArea).toMatch(/^Area\s+[IVX]+$/i);
    expect(sinkhole.sinkholeTypeSummary?.length).toBeGreaterThan(0);
    expect(sinkhole.source).toBe(
      "Florida Geological Survey (FDEP Open Data)",
    );
    expect(Number.isNaN(Date.parse(sinkhole.retrievedAt))).toBe(false);

    const wetlands = await lookupWetlands(geo.lat, geo.lon);

    expect(wetlands.searchRadiusMiles).toBe(0.5);
    expect(typeof wetlands.inWetland).toBe("boolean");
    expect(wetlands.nearbyCount).toBeGreaterThan(0);
    expect(wetlands.nearest.length).toBeGreaterThan(0);
    expect(wetlands.nearest.length).toBeLessThanOrEqual(5);
    expect(wetlands.nearbyCount).toBeGreaterThanOrEqual(wetlands.nearest.length);
    expect(wetlands.nearest[0]?.wetlandType.length).toBeGreaterThan(0);
    expect(wetlands.nearest[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(wetlands.source).toBe("USFWS National Wetlands Inventory");
    expect(Number.isNaN(Date.parse(wetlands.retrievedAt))).toBe(false);

    const cccl = await lookupCccl(geo.lat, geo.lon);

    expect(cccl.searchRadiusMiles).toBe(1);
    expect(cccl.nearCccl).toBe(false);
    expect(cccl.nearestDistanceMiles).toBeNull();
    expect(cccl.source).toBe("FDEP Coastal Construction Control Line");
    expect(Number.isNaN(Date.parse(cccl.retrievedAt))).toBe(false);

    try {
      const surge = await lookupStormSurge(geo.lat, geo.lon);

      expect(surge.inStormSurgeZone).toBe(true);
      expect(surge.category).toMatch(/^[1-5T]$/i);
      expect(surge.categoryLabel?.length).toBeGreaterThan(0);
      expect(surge.county).toBe("Miami-Dade");
      expect(surge.source).toBe("FDEM / RPC Storm Surge Zones (SLOSH MOM)");
      expect(Number.isNaN(Date.parse(surge.retrievedAt))).toBe(false);
    } catch (error) {
      // FDEM / RPC storm surge occasionally 504s; the remaining layers still run.
      expect(error).toBeInstanceOf(SurgeError);
    }

    const landUse = await lookupLandUse(geo.lat, geo.lon);

    expect(landUse.fluccsCode).toBeTruthy();
    expect(landUse.description?.length).toBeGreaterThan(0);
    expect(landUse.level1Description?.toLowerCase()).toContain("urban");
    expect(landUse.source).toBe(
      "FDEP Statewide Land Use / Land Cover (FLUCCS)",
    );
    expect(Number.isNaN(Date.parse(landUse.retrievedAt))).toBe(false);

    const seaLevelRise = await lookupSeaLevelRise(geo.lat, geo.lon);

    expect(seaLevelRise.scenarios.length).toBe(4);
    expect(seaLevelRise.scenarios.map((s) => s.feet)).toEqual([1, 2, 3, 6]);
    for (const scenario of seaLevelRise.scenarios) {
      expect(typeof scenario.inundated).toBe("boolean");
      expect(scenario.depthDescription?.length).toBeGreaterThan(0);
    }
    if (seaLevelRise.lowestInundationFeet != null) {
      expect(seaLevelRise.lowestInundationFeet).toBeGreaterThanOrEqual(1);
      expect(seaLevelRise.lowestInundationDepth?.length).toBeGreaterThan(0);
    }
    expect(seaLevelRise.source).toBe(
      "NOAA Sea Level Rise (UF GeoPlan / FGDL 2022)",
    );
    expect(Number.isNaN(Date.parse(seaLevelRise.retrievedAt))).toBe(false);

    const conservation = await lookupConservation(geo.lat, geo.lon);

    expect(conservation.searchRadiusMiles).toBe(0.5);
    expect(typeof conservation.inConservationOwnedLand).toBe("boolean");
    expect(typeof conservation.inConservationEasement).toBe("boolean");
    expect(typeof conservation.inStateOwnedLand).toBe("boolean");
    expect(conservation.inConservationOwnedLand).toBe(false);
    expect(conservation.nearbyCount).toBeGreaterThan(0);
    expect(conservation.nearest.length).toBeGreaterThan(0);
    expect(conservation.nearest.length).toBeLessThanOrEqual(5);
    expect(conservation.nearbyCount).toBeGreaterThanOrEqual(
      conservation.nearest.length,
    );
    expect(conservation.nearest[0]?.name.length).toBeGreaterThan(0);
    expect(conservation.nearest[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(conservation.source).toBe(
      "FDEP FL-SOLARIS Conservation / State Lands",
    );
    expect(Number.isNaN(Date.parse(conservation.retrievedAt))).toBe(false);

    const ofw = await lookupOfw(geo.lat, geo.lon);

    expect(ofw.searchRadiusMiles).toBe(1);
    expect(typeof ofw.inOutstandingFloridaWater).toBe("boolean");
    expect(ofw.inOutstandingFloridaWater).toBe(false);
    expect(ofw.nearbyCount).toBeGreaterThan(0);
    expect(ofw.nearest.length).toBeGreaterThan(0);
    expect(ofw.nearest.length).toBeLessThanOrEqual(5);
    expect(ofw.nearbyCount).toBeGreaterThanOrEqual(ofw.nearest.length);
    expect(ofw.nearest[0]?.name.toLowerCase()).toMatch(/biscayne/);
    expect(ofw.nearest[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(ofw.source).toBe("FDEP Outstanding Florida Waters");
    expect(Number.isNaN(Date.parse(ofw.retrievedAt))).toBe(false);

    const erp = await lookupErp(geo.lat, geo.lon);

    expect(erp.searchRadiusMiles).toBe(0.5);
    expect(erp.nearbyCount).toBeGreaterThan(0);
    expect(erp.nearest.length).toBeGreaterThan(0);
    expect(erp.nearest.length).toBeLessThanOrEqual(5);
    expect(erp.nearbyCount).toBeGreaterThanOrEqual(erp.nearest.length);
    expect(erp.nearest[0]?.projectName.length).toBeGreaterThan(0);
    expect(erp.nearest[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(typeof erp.nearConservationEasement).toBe("boolean");
    expect(erp.source).toBe("FDEP Environmental Resource Permits");
    expect(Number.isNaN(Date.parse(erp.retrievedAt))).toBe(false);

    const tanks = await lookupTanks(geo.lat, geo.lon);

    expect(tanks.searchRadiusMiles).toBe(0.5);
    expect(tanks.nearbyFacilityCount).toBeGreaterThan(0);
    expect(tanks.nearestFacilities.length).toBeGreaterThan(0);
    expect(tanks.nearestFacilities.length).toBeLessThanOrEqual(5);
    expect(tanks.nearbyFacilityCount).toBeGreaterThanOrEqual(
      tanks.nearestFacilities.length,
    );
    expect(tanks.nearestFacilities[0]?.name.length).toBeGreaterThan(0);
    expect(tanks.nearestFacilities[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(tanks.nearbyDischargeCount).toBeGreaterThan(0);
    expect(tanks.nearestDischarges.length).toBeGreaterThan(0);
    expect(tanks.nearestDischarges[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(tanks.source).toBe(
      "FDEP Storage Tank Contamination Monitoring (STCM)",
    );
    expect(Number.isNaN(Date.parse(tanks.retrievedAt))).toBe(false);

    const hazwaste = await lookupHazwaste(geo.lat, geo.lon);

    expect(hazwaste.searchRadiusMiles).toBe(0.5);
    expect(hazwaste.nearbyCount).toBeGreaterThan(0);
    expect(hazwaste.nearest.length).toBeGreaterThan(0);
    expect(hazwaste.nearest.length).toBeLessThanOrEqual(5);
    expect(hazwaste.nearbyCount).toBeGreaterThanOrEqual(hazwaste.nearest.length);
    expect(hazwaste.nearest[0]?.name.length).toBeGreaterThan(0);
    expect(hazwaste.nearest[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(hazwaste.source).toBe("FDEP CHAZ Hazardous Waste Facilities");
    expect(Number.isNaN(Date.parse(hazwaste.retrievedAt))).toBe(false);

    const icr = await lookupIcr(geo.lat, geo.lon);

    expect(icr.searchRadiusMiles).toBe(2);
    expect(typeof icr.inInstitutionalControl).toBe("boolean");
    expect(icr.inInstitutionalControl).toBe(false);
    expect(icr.nearbyCount).toBeGreaterThan(0);
    expect(icr.nearest.length).toBeGreaterThan(0);
    expect(icr.nearest.length).toBeLessThanOrEqual(5);
    expect(icr.nearbyCount).toBeGreaterThanOrEqual(icr.nearest.length);
    expect(icr.nearest[0]?.name.length).toBeGreaterThan(0);
    expect(icr.nearest[0]?.distanceMiles).toBeLessThanOrEqual(2);
    expect(icr.source).toBe("FDEP Institutional Controls Registry");
    expect(Number.isNaN(Date.parse(icr.retrievedAt))).toBe(false);

    const impaired = await lookupImpairedWaters(geo.lat, geo.lon);

    expect(impaired.searchRadiusMiles).toBe(1);
    expect(impaired.inImpairedWater).toBe(true);
    expect(impaired.waterbodyName?.toLowerCase()).toMatch(/miami river/);
    expect(impaired.wbid).toBeTruthy();
    expect(impaired.parameters.join(" ").toLowerCase()).toMatch(/enterococci/);
    expect(impaired.nearbyCount).toBeGreaterThan(0);
    expect(impaired.nearest.length).toBeGreaterThan(0);
    expect(impaired.nearest.length).toBeLessThanOrEqual(5);
    expect(impaired.nearbyCount).toBeGreaterThanOrEqual(
      impaired.nearest.length,
    );
    expect(impaired.nearest[0]?.name.length).toBeGreaterThan(0);
    expect(impaired.nearest[0]?.distanceMiles).toBeLessThanOrEqual(1);
    expect(impaired.source).toBe("FDEP Impaired Waters");
    expect(Number.isNaN(Date.parse(impaired.retrievedAt))).toBe(false);

    const uic = await lookupUic(geo.lat, geo.lon);

    expect(uic.classVSearchRadiusMiles).toBe(0.5);
    expect(uic.classISearchRadiusMiles).toBe(5);
    expect(uic.nearbyClassVFacilityCount).toBeGreaterThan(0);
    expect(uic.nearbyClassVWellCount).toBeGreaterThanOrEqual(
      uic.nearbyClassVFacilityCount,
    );
    expect(uic.nearestClassV.length).toBeGreaterThan(0);
    expect(uic.nearestClassV.length).toBeLessThanOrEqual(5);
    expect(uic.nearestClassV[0]?.name.length).toBeGreaterThan(0);
    expect(uic.nearestClassV[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(uic.nearbyClassIFacilityCount).toBeGreaterThan(0);
    expect(uic.nearestClassI[0]?.name.toLowerCase()).toMatch(/wwtp|wastewater/);
    expect(uic.nearestClassI[0]?.distanceMiles).toBeLessThanOrEqual(5);
    expect(uic.source).toBe("FDEP Underground Injection Control");
    expect(Number.isNaN(Date.parse(uic.retrievedAt))).toBe(false);

    const wafr = await lookupWafr(geo.lat, geo.lon);

    expect(wafr.stormwaterSearchRadiusMiles).toBe(0.5);
    expect(wafr.nearbyStormwaterCount).toBeGreaterThan(0);
    expect(wafr.nearestStormwater.length).toBeGreaterThan(0);
    expect(wafr.nearestStormwater.length).toBeLessThanOrEqual(5);
    expect(wafr.nearbyStormwaterCount).toBeGreaterThanOrEqual(
      wafr.nearestStormwater.length,
    );
    expect(wafr.nearestStormwater[0]?.name.length).toBeGreaterThan(0);
    expect(wafr.nearestStormwater[0]?.distanceMiles).toBeLessThanOrEqual(0.5);
    expect(wafr.wastewaterSearchRadiusMiles).toBe(2);
    expect(wafr.nearbyWastewaterCount).toBeGreaterThan(0);
    expect(wafr.nearestWastewater.length).toBeGreaterThan(0);
    expect(wafr.nearestWastewater[0]?.name.length).toBeGreaterThan(0);
    expect(wafr.nearestWastewater[0]?.distanceMiles).toBeLessThanOrEqual(2);
    expect(wafr.source).toBe("FDEP Wastewater Facility Regulation (WAFR)");
    expect(Number.isNaN(Date.parse(wafr.retrievedAt))).toBe(false);

    const pws = await lookupPws(geo.lat, geo.lon);

    expect(pws.searchRadiusMiles).toBe(10);
    expect(pws.nearbyPlantCount).toBeGreaterThan(0);
    expect(pws.nearestPlants.length).toBeGreaterThan(0);
    expect(pws.nearestPlants.length).toBeLessThanOrEqual(5);
    expect(pws.nearestPlants[0]?.name.toUpperCase()).toMatch(/MDWASA|MIAMI/);
    expect(pws.nearestPlants[0]?.distanceMiles).toBeLessThanOrEqual(10);
    expect(pws.nearbyWellCount).toBeGreaterThan(0);
    expect(pws.nearestWellSystems.length).toBeGreaterThan(0);
    expect(pws.nearestWellSystems[0]?.distanceMiles).toBeLessThanOrEqual(10);
    expect(pws.nearbyLsliCount).toBeGreaterThan(0);
    expect(pws.nearestLsli[0]?.name.toUpperCase()).toMatch(/MDWASA|MIAMI/);
    expect(pws.source).toBe("FDEP Public Water Supply (PWS)");
    expect(Number.isNaN(Date.parse(pws.retrievedAt))).toBe(false);
  });

  it("returns a clear error for an invalid address", async () => {
    await expect(
      geocodeAddress("zzzxnotanaddress99999 Nowhereville, ZZ 00000"),
    ).rejects.toBeInstanceOf(GeocodeError);

    await expect(
      geocodeAddress("zzzxnotanaddress99999 Nowhereville, ZZ 00000"),
    ).rejects.toThrow(/no matching/i);
  });
});
