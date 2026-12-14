import type { CheckSuccess } from "@/app/api/check/route";

export type RiskTone = "attention" | "ok" | "neutral";

export type RiskSummaryItem = {
  id: string;
  label: string;
  detail: string;
  tone: RiskTone;
};

/**
 * Build a short scan list of the highest-signal flags from a check result.
 */
export function buildRiskSummary(result: CheckSuccess): RiskSummaryItem[] {
  const items: RiskSummaryItem[] = [
    {
      id: "flood",
      label: "Flood SFHA",
      detail: result.inSpecialFloodHazardArea
        ? `Yes · zone ${result.floodZone}`
        : `No · zone ${result.floodZone}`,
      tone: result.inSpecialFloodHazardArea ? "attention" : "ok",
    },
  ];

  if (result.evacuation) {
    items.push({
      id: "evac",
      label: "Evacuation",
      detail: result.evacuation.inEvacuationZone
        ? `In zone${result.evacuation.zone ? ` ${result.evacuation.zone}` : ""}`
        : "Not in a mapped zone",
      tone: result.evacuation.inEvacuationZone ? "attention" : "ok",
    });
  }

  if (result.surge) {
    items.push({
      id: "surge",
      label: "Storm surge",
      detail: result.surge.inStormSurgeZone
        ? result.surge.categoryLabel ?? `Category ${result.surge.category}`
        : "Not in a mapped surge zone",
      tone: result.surge.inStormSurgeZone ? "attention" : "ok",
    });
  }

  if (result.wind) {
    const flags = [
      result.wind.inHighVelocityHurricaneZone ? "HVHZ" : null,
      result.wind.inWindBorneDebrisRegion ? "WBDR" : null,
    ].filter(Boolean);
    items.push({
      id: "wind",
      label: "Wind",
      detail:
        flags.length > 0
          ? `${result.wind.riskCategoryIIWindMph} mph · ${flags.join(" · ")}`
          : `${result.wind.riskCategoryIIWindMph} mph`,
      tone: flags.length > 0 ? "attention" : "neutral",
    });
  }

  if (result.contamination) {
    const hot =
      result.contamination.inBrownfieldSite ||
      result.contamination.nearbyCount > 0;
    items.push({
      id: "contamination",
      label: "Contamination",
      detail: result.contamination.inBrownfieldSite
        ? "In brownfield site"
        : result.contamination.nearbyCount > 0
          ? `${result.contamination.nearbyCount} cleanup site${result.contamination.nearbyCount === 1 ? "" : "s"} nearby`
          : "No nearby cleanup sites",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.sinkhole) {
    const hot = result.sinkhole.nearbyCount > 0;
    items.push({
      id: "sinkhole",
      label: "Sinkhole",
      detail:
        result.sinkhole.nearbyCount > 0
          ? `${result.sinkhole.nearbyCount} report${result.sinkhole.nearbyCount === 1 ? "" : "s"} nearby`
          : result.sinkhole.sinkholeTypeArea
            ? `No nearby reports · ${result.sinkhole.sinkholeTypeArea}`
            : "No nearby reports",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.wetlands) {
    items.push({
      id: "wetlands",
      label: "Wetlands",
      detail: result.wetlands.inWetland
        ? result.wetlands.wetlandType ?? "In mapped wetland"
        : result.wetlands.nearbyCount > 0
          ? `${result.wetlands.nearbyCount} nearby`
          : "Not in a mapped wetland",
      tone: result.wetlands.inWetland ? "attention" : "neutral",
    });
  }

  if (result.cccl) {
    items.push({
      id: "cccl",
      label: "CCCL",
      detail: result.cccl.nearCccl
        ? `${result.cccl.nearestDistanceMiles?.toFixed(2) ?? "?"} mi to line`
        : "Not within 1 mi",
      tone: result.cccl.nearCccl ? "attention" : "ok",
    });
  }

  if (result.landUse?.description) {
    items.push({
      id: "landuse",
      label: "Land use",
      detail: result.landUse.description,
      tone: "neutral",
    });
  }

  if (result.seaLevelRise) {
    items.push({
      id: "slr",
      label: "Sea level rise",
      detail:
        result.seaLevelRise.lowestInundationFeet != null
          ? `Inundated by ${result.seaLevelRise.lowestInundationFeet} ft SLR`
          : "Not inundated at 1–6 ft SLR",
      tone:
        result.seaLevelRise.lowestInundationFeet != null
          ? "attention"
          : "ok",
    });
  }

  if (result.conservation) {
    const onLand =
      result.conservation.inConservationOwnedLand ||
      result.conservation.inConservationEasement ||
      result.conservation.inStateOwnedLand;
    items.push({
      id: "conservation",
      label: "Conservation lands",
      detail: result.conservation.inConservationOwnedLand
        ? result.conservation.conservationSiteName ??
          "In conservation owned land"
        : result.conservation.inConservationEasement
          ? result.conservation.easementName ?? "In conservation easement"
          : result.conservation.inStateOwnedLand
            ? result.conservation.stateOwnedProjectName ?? "On state-owned land"
            : result.conservation.nearbyCount > 0
              ? `${result.conservation.nearbyCount} nearby`
              : "None nearby",
      tone: onLand ? "attention" : "neutral",
    });
  }

  if (result.ofw) {
    items.push({
      id: "ofw",
      label: "Outstanding Waters",
      detail: result.ofw.inOutstandingFloridaWater
        ? result.ofw.name ?? "In Outstanding Florida Water"
        : result.ofw.nearbyCount > 0
          ? `${result.ofw.nearbyCount} nearby`
          : "None nearby",
      tone: result.ofw.inOutstandingFloridaWater ? "attention" : "neutral",
    });
  }

  if (result.erp) {
    const hot =
      result.erp.nearConservationEasement || result.erp.nearbyCount > 0;
    items.push({
      id: "erp",
      label: "ERP permits",
      detail: result.erp.nearConservationEasement
        ? result.erp.easementName ?? "Near ERP conservation easement"
        : result.erp.nearbyCount > 0
          ? `${result.erp.nearbyCount} nearby`
          : "None nearby",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.tanks) {
    const hot =
      result.tanks.nearbyDischargeCount > 0 ||
      result.tanks.nearbyFacilityCount > 0;
    items.push({
      id: "tanks",
      label: "Storage tanks",
      detail:
        result.tanks.nearbyDischargeCount > 0
          ? `${result.tanks.nearbyDischargeCount} petroleum discharge${result.tanks.nearbyDischargeCount === 1 ? "" : "s"} nearby`
          : result.tanks.nearbyFacilityCount > 0
            ? `${result.tanks.nearbyFacilityCount} tank facilit${result.tanks.nearbyFacilityCount === 1 ? "y" : "ies"} nearby`
            : "None nearby",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.hazwaste) {
    items.push({
      id: "hazwaste",
      label: "Hazardous waste",
      detail:
        result.hazwaste.nearbyCount > 0
          ? `${result.hazwaste.nearbyCount} facilit${result.hazwaste.nearbyCount === 1 ? "y" : "ies"} nearby`
          : "None nearby",
      tone: result.hazwaste.nearbyCount > 0 ? "attention" : "ok",
    });
  }

  if (result.icr) {
    items.push({
      id: "icr",
      label: "Institutional controls",
      detail: result.icr.inInstitutionalControl
        ? result.icr.siteName ?? "On an ICR boundary"
        : result.icr.nearbyCount > 0
          ? `${result.icr.nearbyCount} nearby`
          : "None nearby",
      tone: result.icr.inInstitutionalControl ? "attention" : "neutral",
    });
  }

  if (result.impaired) {
    items.push({
      id: "impaired",
      label: "Impaired waters",
      detail: result.impaired.inImpairedWater
        ? result.impaired.waterbodyName ?? "In an impaired WBID"
        : result.impaired.nearbyCount > 0
          ? `${result.impaired.nearbyCount} nearby`
          : "None nearby",
      tone: result.impaired.inImpairedWater ? "attention" : "neutral",
    });
  }

  if (result.uic) {
    const classI = result.uic.nearbyClassIFacilityCount;
    const classV = result.uic.nearbyClassVFacilityCount;
    items.push({
      id: "uic",
      label: "Injection wells",
      detail:
        classI > 0
          ? `${classI} Class I facilit${classI === 1 ? "y" : "ies"} nearby`
          : classV > 0
            ? `${classV} Class V facilit${classV === 1 ? "y" : "ies"} nearby`
            : "None nearby",
      tone: classI > 0 || classV > 0 ? "attention" : "ok",
    });
  }

  if (result.wafr) {
    const wastewater = result.wafr.nearbyWastewaterCount;
    const stormwater = result.wafr.nearbyStormwaterCount;
    items.push({
      id: "wafr",
      label: "Wastewater",
      detail:
        wastewater > 0
          ? `${wastewater} wastewater facilit${wastewater === 1 ? "y" : "ies"} nearby`
          : stormwater > 0
            ? `${stormwater} NPDES stormwater nearby`
            : "None nearby",
      tone: wastewater > 0 || stormwater > 0 ? "attention" : "ok",
    });
  }

  if (result.pws) {
    const lead = result.pws.nearestLsli.reduce(
      (sum, item) => sum + (item.leadCount ?? 0),
      0,
    );
    const unknown = result.pws.nearestLsli.reduce(
      (sum, item) => sum + (item.unknownCount ?? 0),
      0,
    );
    items.push({
      id: "pws",
      label: "Public water",
      detail:
        lead > 0
          ? `${lead.toLocaleString("en-US")} confirmed lead SL nearby`
          : unknown > 0
            ? "Unknown lead inventory nearby"
            : result.pws.nearbyPlantCount > 0
              ? `${result.pws.nearbyPlantCount} PWS plant${result.pws.nearbyPlantCount === 1 ? "" : "s"} nearby`
              : "None nearby",
      tone:
        lead > 0 || unknown > 0 || result.pws.nearbyPlantCount > 0
          ? "attention"
          : "ok",
    });
  }

  if (result.aquatic) {
    items.push({
      id: "aquatic",
      label: "Aquatic preserve",
      detail: result.aquatic.inAquaticPreserve
        ? result.aquatic.name
          ? `In ${result.aquatic.name}`
          : "In aquatic preserve"
        : result.aquatic.nearbyPreserveCount > 0
          ? `${result.aquatic.nearbyPreserveCount} nearby`
          : "None nearby",
      tone:
        result.aquatic.inAquaticPreserve ||
        result.aquatic.nearbyPreserveCount > 0
          ? "attention"
          : "ok",
    });
  }

  if (result.septic) {
    items.push({
      id: "septic",
      label: "Septic",
      detail:
        result.septic.nearbyCount > 0
          ? `${result.septic.nearbyCount} nearby`
          : "None nearby",
      tone: result.septic.nearbyCount > 0 ? "attention" : "ok",
    });
  }

  if (result.bmap) {
    const hot =
      result.bmap.inBmap ||
      result.bmap.inSpringsPriorityFocusArea ||
      result.bmap.inAlternativeRestorationPlan ||
      result.bmap.nearbyBmapCount > 0 ||
      result.bmap.nearbySpringsPfaCount > 0 ||
      result.bmap.nearbyAlternativePlanCount > 0;
    items.push({
      id: "bmap",
      label: "BMAP / restoration",
      detail: result.bmap.inBmap
        ? result.bmap.bmapName
          ? `In ${result.bmap.bmapName}`
          : "In BMAP"
        : result.bmap.inAlternativeRestorationPlan
          ? result.bmap.alternativePlanName ?? "In restoration plan"
          : result.bmap.inSpringsPriorityFocusArea
            ? result.bmap.springsPfaName ?? "In springs PFA"
            : result.bmap.nearbyAlternativePlanCount > 0
              ? `${result.bmap.nearbyAlternativePlanCount} restoration plan${result.bmap.nearbyAlternativePlanCount === 1 ? "" : "s"} nearby`
              : result.bmap.nearbyBmapCount > 0
                ? `${result.bmap.nearbyBmapCount} BMAP${result.bmap.nearbyBmapCount === 1 ? "" : "s"} nearby`
                : result.bmap.nearbySpringsPfaCount > 0
                  ? `${result.bmap.nearbySpringsPfaCount} springs PFA nearby`
                  : "None nearby",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.mitigation) {
    items.push({
      id: "mitigation",
      label: "Mitigation banks",
      detail: result.mitigation.inServiceArea
        ? `${result.mitigation.serviceAreaCount} service area${result.mitigation.serviceAreaCount === 1 ? "" : "s"}`
        : result.mitigation.nearbyBankCount > 0
          ? `${result.mitigation.nearbyBankCount} bank${result.mitigation.nearbyBankCount === 1 ? "" : "s"} nearby`
          : "None nearby",
      tone:
        result.mitigation.inServiceArea || result.mitigation.nearbyBankCount > 0
          ? "attention"
          : "ok",
    });
  }

  if (result.nnc) {
    const hot =
      result.nnc.nearbyEstuaryCount > 0 || result.nnc.nearbyCoastalCount > 0;
    items.push({
      id: "nnc",
      label: "Nutrient criteria",
      detail:
        result.nnc.nearbyEstuaryCount > 0
          ? `${result.nnc.nearbyEstuaryCount} estuary NNC nearby`
          : result.nnc.nearbyCoastalCount > 0
            ? `${result.nnc.nearbyCoastalCount} coastal NNC nearby`
            : result.nnc.inStreamNutrientRegion
              ? result.nnc.streamRegion
                ? `Stream region ${result.nnc.streamRegion}`
                : "Stream nutrient region"
              : "None nearby",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.aquifer) {
    const hot =
      (result.aquifer.highestIndex ?? 0) >= 140 ||
      Boolean(
        result.aquifer.highestVulnerability?.toLowerCase().includes("high"),
      );
    items.push({
      id: "aquifer",
      label: "Aquifer DRASTIC",
      detail:
        result.aquifer.highestVulnerability && result.aquifer.highestIndex != null
          ? `${result.aquifer.highestVulnerability} · index ${result.aquifer.highestIndex}`
          : result.aquifer.surficial
            ? "Surficial rated"
            : "No DRASTIC rating",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.arms) {
    const aqiHot = Boolean(
      result.arms.highestAqiCategory &&
        result.arms.highestAqiCategory.toUpperCase() !== "GOOD",
    );
    const hot = result.arms.nearbyActiveCount > 0 || aqiHot;
    items.push({
      id: "arms",
      label: "Air quality",
      detail:
        result.arms.nearbyActiveCount > 0
          ? `${result.arms.nearbyActiveCount} active ARMS nearby`
          : result.arms.highestAqiCategory
            ? result.arms.highestAqiValue != null
              ? `AQI ${result.arms.highestAqiCategory} · ${result.arms.highestAqiValue}`
              : `AQI ${result.arms.highestAqiCategory}`
            : result.arms.nearbyFacilityCount > 0
              ? `${result.arms.nearbyFacilityCount} ARMS nearby`
              : "None nearby",
      tone: hot ? "attention" : "ok",
    });
  }

  if (result.cleanMarina) {
    const marinaCount = result.cleanMarina.nearbyMarinaCount;
    const pumpoutCount = result.cleanMarina.nearbyPumpoutCount;
    const hot = marinaCount > 0 || pumpoutCount > 0;
    const marinaLabel =
      marinaCount > 0
        ? `${marinaCount} Clean Marina${marinaCount === 1 ? "" : "s"}`
        : null;
    const pumpoutLabel =
      pumpoutCount > 0
        ? `${pumpoutCount} pumpout${pumpoutCount === 1 ? "" : "s"}`
        : null;
    items.push({
      id: "cleanMarina",
      label: "Clean Marina",
      detail: hot
        ? [marinaLabel, pumpoutLabel].filter(Boolean).join(" · ") + " nearby"
        : "None nearby",
      tone: "ok",
    });
  }

  return items;
}

export function sectionDefaultOpen(
  result: CheckSuccess,
  section: RiskSummaryItem["id"] | "parcel",
): boolean {
  switch (section) {
    case "flood":
      return result.inSpecialFloodHazardArea;
    case "evac":
      return Boolean(result.evacuation?.inEvacuationZone);
    case "surge":
      return Boolean(result.surge?.inStormSurgeZone);
    case "wind":
      return Boolean(
        result.wind?.inHighVelocityHurricaneZone ||
          result.wind?.inWindBorneDebrisRegion,
      );
    case "contamination":
      return Boolean(
        result.contamination?.inBrownfieldSite ||
          (result.contamination?.nearbyCount ?? 0) > 0,
      );
    case "sinkhole":
      return (result.sinkhole?.nearbyCount ?? 0) > 0;
    case "wetlands":
      return Boolean(result.wetlands?.inWetland);
    case "cccl":
      return Boolean(result.cccl?.nearCccl);
    case "slr":
      return result.seaLevelRise?.lowestInundationFeet != null;
    case "conservation":
      return Boolean(
        result.conservation?.inConservationOwnedLand ||
          result.conservation?.inConservationEasement ||
          result.conservation?.inStateOwnedLand,
      );
    case "ofw":
      return Boolean(result.ofw?.inOutstandingFloridaWater);
    case "erp":
      return Boolean(
        result.erp?.nearConservationEasement ||
          (result.erp?.nearbyCount ?? 0) > 0,
      );
    case "tanks":
      return Boolean(
        (result.tanks?.nearbyDischargeCount ?? 0) > 0 ||
          (result.tanks?.nearbyFacilityCount ?? 0) > 0,
      );
    case "hazwaste":
      return (result.hazwaste?.nearbyCount ?? 0) > 0;
    case "icr":
      return Boolean(result.icr?.inInstitutionalControl);
    case "impaired":
      return Boolean(result.impaired?.inImpairedWater);
    case "uic":
      return (result.uic?.nearbyClassIFacilityCount ?? 0) > 0;
    case "wafr":
      return (result.wafr?.nearbyWastewaterCount ?? 0) > 0;
    case "pws":
      return (
        (result.pws?.nearestLsli.some(
          (item) => (item.leadCount ?? 0) > 0 || (item.unknownCount ?? 0) > 0,
        ) ??
          false) ||
        (result.pws?.nearbyPlantCount ?? 0) > 0
      );
    case "aquatic":
      return Boolean(
        result.aquatic?.inAquaticPreserve ||
          (result.aquatic?.nearbyPreserveCount ?? 0) > 0,
      );
    case "septic":
      return (result.septic?.nearbyCount ?? 0) > 0;
    case "bmap":
      return Boolean(
        result.bmap?.inBmap ||
          result.bmap?.inSpringsPriorityFocusArea ||
          result.bmap?.inAlternativeRestorationPlan ||
          (result.bmap?.nearbyBmapCount ?? 0) > 0 ||
          (result.bmap?.nearbySpringsPfaCount ?? 0) > 0 ||
          (result.bmap?.nearbyAlternativePlanCount ?? 0) > 0,
      );
    case "mitigation":
      return Boolean(
        result.mitigation?.inServiceArea ||
          (result.mitigation?.nearbyBankCount ?? 0) > 0,
      );
    case "nnc":
      return Boolean(
        (result.nnc?.nearbyEstuaryCount ?? 0) > 0 ||
          (result.nnc?.nearbyCoastalCount ?? 0) > 0,
      );
    case "aquifer":
      return (result.aquifer?.highestIndex ?? 0) >= 140;
    case "arms":
      return Boolean(
        (result.arms?.nearbyActiveCount ?? 0) > 0 ||
          (result.arms?.highestAqiCategory &&
            result.arms.highestAqiCategory.toUpperCase() !== "GOOD"),
      );
    case "cleanMarina":
      return Boolean(
        (result.cleanMarina?.nearbyMarinaCount ?? 0) > 0 ||
          (result.cleanMarina?.nearbyPumpoutCount ?? 0) > 0,
      );
    case "landuse":
    case "parcel":
    default:
      return false;
  }
}
