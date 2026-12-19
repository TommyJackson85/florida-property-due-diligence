/**
 * Continue / hold / pass screening rules (pure).
 *
 * Labels (product meaning — screening only, not clearance or advice):
 * - continue — no screened issues and no soft unknowns on this public-record screen
 * - hold — material gaps, watches, or soft unknowns still need document review
 * - pass — hard red-flag blocker on this screen (not a legal/underwriting decision)
 *
 * Missing evidence is never treated as safe. Soft unknowns force Hold.
 */

import type {
  Finding,
  OutcomeTrigger,
  ScreeningOutcome,
} from "@/lib/types/report";

export type OutcomeEvaluation = {
  outcome: ScreeningOutcome;
  reasons: string[];
  /** Structured triggers for the “Why this outcome” audit panel. */
  triggers: OutcomeTrigger[];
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

/** User-facing hold reason prefix. Machine outcome stays `hold`. */
const HOLD_REASON_PREFIX = "Needs document review: ";

function trigger(
  ruleId: string,
  detail: string,
  finding?: Finding,
): OutcomeTrigger {
  return {
    ruleId,
    detail,
    findingKey: finding?.key,
    findingLabel: finding?.label,
  };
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
    const reasons = [
      "Pass: hard red-flag finding(s) on the public-record screen",
      ...redFlags.map(
        (f) =>
          `${f.label}: ${f.status}${f.value ? ` — ${f.value}` : ""}`,
      ),
      "Screening only — not legal advice; a cured red flag can change the outcome after re-check",
    ];
    const triggers: OutcomeTrigger[] = [
      trigger(
        "pass_red_flag",
        "Hard red-flag finding(s) on the public-record screen",
      ),
      ...redFlags.map((f) =>
        trigger(
          "pass_red_flag_finding",
          `${f.status}${f.value ? ` — ${f.value}` : ""}`,
          f,
        ),
      ),
    ];
    return { outcome: "pass", reasons, triggers };
  }

  const reasons: string[] = [];
  const triggers: OutcomeTrigger[] = [];
  const condo = isCondoIndicated(map);

  const flood = map.get("flood_zone");
  if (!flood || flood.status !== "found") {
    const detail = `FEMA flood zone is ${flood?.status ?? "missing"} — confirm NFHL mapping before proceeding`;
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_flood_unconfirmed", detail, flood));
  } else if (flood.severity === "watch" || flood.severity === "red_flag") {
    const detail = `${flood.label} is ${flood.severity} (${flood.value ?? flood.status})`;
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_flood_severity", detail, flood));
  }

  const identity =
    map.get("dbpr_condo_project") ?? map.get("property_use") ?? null;
  if (!identity || identity.status === "unknown") {
    const detail =
      "property / condo identity not confirmed (DBPR project or DOR use)";
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_identity_unconfirmed", detail, identity ?? undefined));
  } else if (identity.status === "not_found" && condo) {
    const detail = `${identity.label} not found while condo is indicated`;
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_identity_not_found", detail, identity));
  } else if (
    identity.key === "property_use" &&
    identity.status === "found" &&
    identity.severity === "watch"
  ) {
    const detail =
      "property use suggests this may not be a condominium — confirm product type";
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_property_use_watch", detail, identity));
  }

  if (condo) {
    const standing = map.get("association_standing");
    if (!standing || standing.status !== "found") {
      const detail = `association Sunbiz standing is ${standing?.status ?? "missing"}`;
      reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
      triggers.push(trigger("hold_standing_unconfirmed", detail, standing));
    } else if (standing.severity === "watch") {
      const detail = `association standing watch — ${standing.value ?? standing.status}`;
      reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
      triggers.push(trigger("hold_standing_watch", detail, standing));
    }

    const sirs = map.get("sirs_filing");
    if (sirs?.status === "not_found") {
      const detail =
        "SIRS not found in the DBPR database — request the study from the seller";
      reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
      triggers.push(trigger("hold_sirs_not_found", detail, sirs));
    } else if (sirs?.severity === "watch") {
      const detail = `SIRS filing watch — ${sirs.value ?? sirs.status}`;
      reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
      triggers.push(trigger("hold_sirs_watch", detail, sirs));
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
      const dueHint = finding.value?.split(" · ")[0]?.trim();
      const detail = dueHint
        ? `Milestone inspection estimate is watch — ${dueHint}`
        : "Milestone inspection estimate is watch — request CO / milestone report";
      reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
      triggers.push(trigger("hold_milestone_watch", detail, finding));
      watchHoldKeys.add(finding.key);
      continue;
    }
    const detail = `${finding.label} is watch (${finding.value ?? finding.status})`;
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_watch_key", detail, finding));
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
    const detail = `${f.label} remains unknown`;
    reasons.push(`${HOLD_REASON_PREFIX}${detail}`);
    triggers.push(trigger("hold_hard_unknown", detail, f));
  }

  if (reasons.length > 0) {
    const softUnknownLabels = findings
      .filter((f) => f.status === "unknown" && SOFT_UNKNOWN_KEYS.has(f.key))
      .map((f) => f.label);
    if (softUnknownLabels.length > 0) {
      reasons.push(
        `Also request docs for soft unknowns: ${softUnknownLabels.join(", ")}`,
      );
      triggers.push(
        trigger(
          "note_soft_unknowns",
          `Soft unknowns (docs still needed): ${softUnknownLabels.join(", ")}`,
        ),
      );
    }
    reasons.push(
      "Screening only — Needs document review means investigate / request documents, not a final underwriting decision",
    );
    return { outcome: "hold", reasons, triggers };
  }

  const softUnknownLabels = findings
    .filter((f) => f.status === "unknown" && SOFT_UNKNOWN_KEYS.has(f.key))
    .map((f) => f.label);

  // Soft unknowns never yield Continue — missing evidence is not clearance.
  if (softUnknownLabels.length > 0) {
    return {
      outcome: "hold",
      reasons: [
        `${HOLD_REASON_PREFIX}document-review items remain unknown — ${softUnknownLabels.join(", ")}`,
        "Screening only — Needs document review means fields on this screen are incomplete; not a final underwriting decision",
      ],
      triggers: [
        trigger(
          "hold_soft_unknowns",
          `Document-review items remain unknown: ${softUnknownLabels.join(", ")}`,
        ),
      ],
    };
  }

  const continueReasons = [
    "No screened issues found in checked sources. Not a clearance. No red-flag blockers and no soft unknowns; flood zone and property identity returned data",
  ];
  const continueTriggers: OutcomeTrigger[] = [
    trigger(
      "continue_gates_clear",
      "No red-flag blockers and no soft unknowns; flood zone and property identity returned data on this public-record screen",
    ),
  ];
  if (condo) {
    continueReasons.push(
      "Condo indicated with active association standing on the Sunbiz snapshot",
    );
    continueTriggers.push(
      trigger(
        "continue_condo_standing",
        "Condo indicated with active association standing on the Sunbiz snapshot",
        map.get("association_standing"),
      ),
    );
  }
  continueReasons.push(
    "Screening only — “No screened issues found in checked sources. Not a clearance.” is not a clean bill of health; complete the document checklist",
  );

  return {
    outcome: "continue",
    reasons: continueReasons,
    triggers: continueTriggers,
  };
}
