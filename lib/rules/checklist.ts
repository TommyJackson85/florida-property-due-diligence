/**
 * Document-request checklist generator (pure).
 * Items are derived only from Finding records — never invents “cleared” status.
 */

import type { ChecklistItem, Finding } from "@/lib/types/report";

function findingMap(findings: Finding[]): Map<string, Finding> {
  return new Map(findings.map((f) => [f.key, f]));
}

function isCondoIndicated(findings: Finding[]): boolean {
  const byKey = findingMap(findings);
  const propertyUse = byKey.get("property_use");
  if (propertyUse?.status === "found" && propertyUse.value) {
    const v = propertyUse.value.toLowerCase();
    if (v.includes("condominium") || v.includes(" — condominium")) return true;
  }
  const dbpr = byKey.get("dbpr_condo_project");
  if (dbpr?.status === "found") return true;
  return false;
}

function pushUnique(
  items: ChecklistItem[],
  seen: Set<string>,
  item: ChecklistItem,
): void {
  if (seen.has(item.id)) return;
  seen.add(item.id);
  items.push(item);
}

/**
 * Build a seller document-request checklist from screening findings.
 * Ordering follows the report categories; duplicates are collapsed by id.
 */
export function buildDocumentChecklist(findings: Finding[]): ChecklistItem[] {
  const byKey = findingMap(findings);
  const items: ChecklistItem[] = [];
  const seen = new Set<string>();
  const condo = isCondoIndicated(findings);

  if (condo) {
    pushUnique(items, seen, {
      id: "estoppel",
      label: "Association estoppel letter (current assessments, delinquencies, pending specials)",
      reason: "Condo/co-op indicated by parcel or DBPR match",
    });
    pushUnique(items, seen, {
      id: "governing_docs",
      label: "Declaration, bylaws, articles, and recorded amendments",
      reason: "Condo/co-op indicated by parcel or DBPR match",
    });
  }

  const milestone = byKey.get("milestone_inspection");
  if (
    milestone &&
    (milestone.status === "unknown" ||
      milestone.status === "not_found" ||
      milestone.severity !== "info")
  ) {
    pushUnique(items, seen, {
      id: "milestone_report",
      label:
        "Milestone inspection report / phase-two engineer letter (Fla. Stat. §553.899), if applicable",
      reason: `${milestone.label}: ${milestone.status}${
        milestone.severity !== "info" ? ` (${milestone.severity})` : ""
      }`,
    });
  }

  const stories = byKey.get("stories");
  if (
    stories &&
    (stories.status !== "found" ||
      /exact count|inferred/i.test(stories.value ?? ""))
  ) {
    pushUnique(items, seen, {
      id: "story_count",
      label: "Confirm habitable story count (building plans, appraisal, or seller affidavit)",
      reason: `${stories.label}: ${stories.status}${
        stories.value ? ` — ${stories.value}` : ""
      }`,
    });
  }

  const sirs = byKey.get("sirs_filing");
  if (sirs && (sirs.status !== "found" || sirs.severity !== "info")) {
    pushUnique(items, seen, {
      id: "sirs_study",
      label:
        "Structural Integrity Reserve Study (SIRS) and board adoption / funding plan",
      reason: `${sirs.label}: ${sirs.status}${
        sirs.status === "found" ? " — request the underlying study" : ""
      }`,
    });
  } else if (sirs?.status === "found") {
    pushUnique(items, seen, {
      id: "sirs_study",
      label:
        "Copy of the filed / board-adopted Structural Integrity Reserve Study",
      reason: "SIRS list hit is not the study itself",
    });
  }

  const special = byKey.get("special_assessment");
  if (special && special.status !== "found") {
    pushUnique(items, seen, {
      id: "special_assessments",
      label: "Special assessment history (last 5 years) and any pending/noticed assessments",
      reason: `${special.label}: ${special.status} (not in a public statewide feed)`,
    });
  }

  const dues = byKey.get("association_dues");
  if (dues && dues.status !== "found") {
    pushUnique(items, seen, {
      id: "budget_dues",
      label: "Current operating budget, reserve schedule, and unit dues ledger",
      reason: `${dues.label}: ${dues.status} (not in a public statewide feed)`,
    });
  }

  const insurance = byKey.get("master_insurance");
  if (
    insurance &&
    (insurance.status !== "found" || insurance.severity !== "info")
  ) {
    pushUnique(items, seen, {
      id: "master_policy",
      label:
        "Master insurance declarations page, COI, and recent renewal / premium notice",
      reason: `${insurance.label}: ${insurance.status} (master policy not auto-fetched)`,
    });
  }

  const litigation = byKey.get("litigation");
  if (
    litigation &&
    (litigation.status !== "found" || litigation.severity !== "info")
  ) {
    pushUnique(items, seen, {
      id: "litigation_disclosure",
      label:
        "Written litigation / claims disclosure and association attorney contact",
      reason: `${litigation.label}: ${litigation.status} (public dockets not auto-queried)`,
    });
  }

  const flood = byKey.get("flood_zone");
  if (flood) {
    const needsFloodDocs =
      flood.status !== "found" ||
      flood.severity === "watch" ||
      flood.severity === "red_flag" ||
      (flood.value?.toUpperCase().includes("SFHA") ?? false);
    if (needsFloodDocs) {
      pushUnique(items, seen, {
        id: "flood_docs",
        label:
          "Elevation certificate (if any) and evidence of building / unit flood insurance",
        reason: `${flood.label}: ${flood.status}${
          flood.severity !== "info" ? ` (${flood.severity})` : ""
        }`,
      });
    }
  }

  const evacuation = byKey.get("evacuation_zone");
  if (
    evacuation &&
    (evacuation.status !== "found" ||
      evacuation.severity === "watch" ||
      evacuation.severity === "red_flag")
  ) {
    pushUnique(items, seen, {
      id: "evac_zone_confirm",
      label:
        "Confirm current Know Your Zone orders and association hurricane / evacuation procedures",
      reason: `${evacuation.label}: ${evacuation.status}${
        evacuation.severity !== "info" ? ` (${evacuation.severity})` : ""
      }`,
    });
  }

  const wind = byKey.get("wind_design");
  if (
    wind &&
    (wind.status !== "found" ||
      wind.severity === "watch" ||
      wind.severity === "red_flag")
  ) {
    pushUnique(items, seen, {
      id: "wind_mitigation",
      label:
        "Wind mitigation inspection / Form 1802 and master policy wind deductible terms",
      reason: `${wind.label}: ${wind.status}${
        wind.severity !== "info" ? ` (${wind.severity})` : ""
      }`,
    });
  }

  const standing = byKey.get("association_standing");
  if (
    standing &&
    (standing.status !== "found" ||
      standing.severity === "watch" ||
      standing.severity === "red_flag")
  ) {
    pushUnique(items, seen, {
      id: "sunbiz_standing",
      label: "Current Sunbiz detail printout / certificate of status for the association",
      reason: `${standing.label}: ${standing.status}${
        standing.severity !== "info" ? ` (${standing.severity})` : ""
      }`,
    });
  }

  const dbpr = byKey.get("dbpr_condo_project");
  if (dbpr?.status === "found" && dbpr.value?.toLowerCase().includes("delinquent")) {
    pushUnique(items, seen, {
      id: "dbpr_compliance",
      label: "DBPR compliance correspondence and cure documentation",
      reason: "DBPR secondary status includes Delinquent",
    });
  }
  if (dbpr && (dbpr.status === "unknown" || dbpr.status === "not_found")) {
    pushUnique(items, seen, {
      id: "project_identity",
      label: "Confirm condo project number / association legal name with the seller",
      reason: `${dbpr.label}: ${dbpr.status}`,
    });
  }

  const contamination = byKey.get("nearby_contamination");
  if (
    contamination &&
    (contamination.status === "unknown" ||
      contamination.severity === "watch" ||
      contamination.severity === "red_flag")
  ) {
    pushUnique(items, seen, {
      id: "phase_i_esa",
      label: "Phase I environmental site assessment (and any Phase II if recommended)",
      reason: `${contamination.label}: ${contamination.status}${
        contamination.severity !== "info" ? ` (${contamination.severity})` : ""
      }`,
    });
  }

  const tanks = byKey.get("storage_tanks");
  if (
    tanks &&
    (tanks.status === "unknown" ||
      tanks.severity === "watch" ||
      tanks.severity === "red_flag")
  ) {
    pushUnique(items, seen, {
      id: "tank_records",
      label: "Storage-tank / discharge records and any tank removal documentation",
      reason: `${tanks.label}: ${tanks.status}${
        tanks.severity !== "info" ? ` (${tanks.severity})` : ""
      }`,
    });
  }

  const wetlands = byKey.get("wetlands");
  if (
    wetlands &&
    (wetlands.status === "unknown" || wetlands.severity === "watch")
  ) {
    pushUnique(items, seen, {
      id: "wetland_delineation",
      label: "Wetland delineation / jurisdictional determination (if development contemplated)",
      reason: `${wetlands.label}: ${wetlands.status}${
        wetlands.severity !== "info" ? ` (${wetlands.severity})` : ""
      }`,
    });
  }

  return items;
}
