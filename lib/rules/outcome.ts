/**
 * Continue / hold / pass screening rules (pure).
 *
 * Labels (product meaning):
 * - continue — public-record screen shows no hard blockers; still request docs
 * - hold — material gaps or watches; investigate before proceeding
 * - pass — hard red-flag blocker; pass on the deal pending cure / more diligence
 *
 * Missing evidence is never treated as safe.
 */

import type {
  Finding,
  ScreeningOutcome,
} from "@/lib/types/report";

export type OutcomeEvaluation = {
  outcome: ScreeningOutcome;
  reasons: string[];
};

/** Keys that can stay unknown without forcing hold when other gates pass. */
const SOFT_UNKNOWN_KEYS = new Set([
  "stories",
  "special_assessment",
  "association_dues",
  "master_insurance",
  "litigation", // manual-assist only today
  "assessed_value",
  "last_sale",
  // Storm context — material for insurance / planning, not alone a Hold gate.
  "evacuation_zone",
  "wind_design",
  // Optional environmental context — supplemental, not a core screening gate.
  "nearby_contamination",
  "storage_tanks",
  "wetlands",
  "sinkhole_hazard",
  "cccl_proximity",
]);

/** Watches on these keys force hold (not pass). */
const HOLD_WATCH_KEYS = new Set([
  "flood_zone",
  "association_standing",
  "sirs_filing",
  "milestone_inspection",
  "dbpr_condo_project",
  "property_use",
]);

function byKey(findings: Finding[]): Map<string, Finding> {
  return new Map(findings.map((f) => [f.key, f]));
}

function isCondoIndicated(map: Map<string, Finding>): boolean {
  const propertyUse = map.get("property_use");
  if (propertyUse?.status === "found" && propertyUse.value) {
    const v = propertyUse.value.toLowerCase();
    if (v.includes("condominium") || v.includes(" — condominium")) return true;
  }
  return map.get("dbpr_condo_project")?.status === "found";
}

/**
 * Evaluate screening outcome from findings only.
 */
export function evaluateScreeningOutcome(
  findings: Finding[],
): OutcomeEvaluation {
  const map = byKey(findings);
  const redFlags = findings.filter((f) => f.severity === "red_flag");
  if (redFlags.length > 0) {
    return {
      outcome: "pass",
      reasons: [
        "Pass: hard red-flag finding(s) on the public-record screen",
        ...redFlags.map(
          (f) =>
            `${f.label}: ${f.status}${f.value ? ` — ${f.value}` : ""}`,
        ),
        "Screening only — not legal advice; a cured red flag can change the outcome after re-check",
      ],
    };
  }

  const reasons: string[] = [];
  const condo = isCondoIndicated(map);

  const flood = map.get("flood_zone");
  if (!flood || flood.status !== "found") {
    reasons.push(
      `Hold: FEMA flood zone is ${flood?.status ?? "missing"} — confirm NFHL mapping before proceeding`,
    );
  } else if (flood.severity === "watch" || flood.severity === "red_flag") {
    reasons.push(
      `Hold: ${flood.label} is ${flood.severity} (${flood.value ?? flood.status})`,
    );
  }

  const identity =
    map.get("dbpr_condo_project") ?? map.get("property_use") ?? null;
  if (!identity || identity.status === "unknown") {
    reasons.push(
      "Hold: property / condo identity not confirmed (DBPR project or DOR use)",
    );
  } else if (identity.status === "not_found" && condo) {
    reasons.push(`Hold: ${identity.label} not found while condo is indicated`);
  } else if (
    identity.key === "property_use" &&
    identity.status === "found" &&
    identity.severity === "watch"
  ) {
    reasons.push(
      "Hold: property use suggests this may not be a condominium — confirm product type",
    );
  }

  if (condo) {
    const standing = map.get("association_standing");
    if (!standing || standing.status !== "found") {
      reasons.push(
        `Hold: association Sunbiz standing is ${standing?.status ?? "missing"}`,
      );
    } else if (standing.severity === "watch") {
      reasons.push(
        `Hold: association standing watch — ${standing.value ?? standing.status}`,
      );
    }

    const sirs = map.get("sirs_filing");
    if (sirs?.status === "not_found") {
      reasons.push(
        "Hold: SIRS not found in the DBPR database — request the study from the seller",
      );
    } else if (sirs?.severity === "watch") {
      reasons.push(`Hold: SIRS filing watch — ${sirs.value ?? sirs.status}`);
    }
  }

  /** Keys that already contributed a Hold from a watch — skip duplicate unknown lines. */
  const watchHoldKeys = new Set<string>();

  for (const finding of findings) {
    if (finding.severity !== "watch") continue;
    if (!HOLD_WATCH_KEYS.has(finding.key)) continue;
    // Already covered above for flood / standing / sirs / identity.
    if (
      finding.key === "flood_zone" ||
      finding.key === "association_standing" ||
      finding.key === "sirs_filing" ||
      finding.key === "dbpr_condo_project" ||
      finding.key === "property_use"
    ) {
      continue;
    }
    if (finding.key === "milestone_inspection") {
      // Keep Hold short — full caveats stay on the finding row.
      const dueHint = finding.value?.split(" · ")[0]?.trim();
      reasons.push(
        dueHint
          ? `Hold: Milestone inspection estimate is watch — ${dueHint}`
          : "Hold: Milestone inspection estimate is watch — request CO / milestone report",
      );
      watchHoldKeys.add(finding.key);
      continue;
    }
    reasons.push(
      `Hold: ${finding.label} is watch (${finding.value ?? finding.status})`,
    );
    watchHoldKeys.add(finding.key);
  }

  const hardUnknowns = findings.filter(
    (f) =>
      f.status === "unknown" &&
      !SOFT_UNKNOWN_KEYS.has(f.key) &&
      !watchHoldKeys.has(f.key) &&
      f.key !== "flood_zone" && // already handled
      !(condo && f.key === "association_standing") &&
      f.key !== "dbpr_condo_project" &&
      f.key !== "property_use",
  );
  for (const f of hardUnknowns) {
    reasons.push(`Hold: ${f.label} remains unknown`);
  }

  if (reasons.length > 0) {
    const softUnknownLabels = findings
      .filter((f) => f.status === "unknown" && SOFT_UNKNOWN_KEYS.has(f.key))
      .map((f) => f.label);
    if (softUnknownLabels.length > 0) {
      reasons.push(
        `Also request docs for soft unknowns: ${softUnknownLabels.join(", ")}`,
      );
    }
    reasons.push(
      "Screening only — Hold means investigate / request documents, not a final underwriting decision",
    );
    return { outcome: "hold", reasons };
  }

  const softUnknownLabels = findings
    .filter((f) => f.status === "unknown" && SOFT_UNKNOWN_KEYS.has(f.key))
    .map((f) => f.label);

  const continueReasons = [
    "Continue: no red-flag blockers; flood zone and property identity confirmed on the public-record screen",
  ];
  if (condo) {
    continueReasons.push(
      "Condo indicated with active association standing on the Sunbiz snapshot",
    );
  }
  if (softUnknownLabels.length > 0) {
    continueReasons.push(
      `Still request documents for: ${softUnknownLabels.join(", ")}`,
    );
  }
  continueReasons.push(
    "Screening only — Continue is not a clean bill of health; complete the document checklist",
  );

  return { outcome: "continue", reasons: continueReasons };
}
