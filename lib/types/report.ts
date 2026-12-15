/**
 * Core condo screening report types.
 * Status is never implied as safe: missing evidence is `unknown`.
 */

export type FindingStatus = "found" | "not_found" | "unknown";

export type FindingSeverity = "info" | "watch" | "red_flag";

export type FindingCategory =
  | "structure"
  | "reserves"
  | "financial"
  | "insurance"
  | "litigation"
  | "flood"
  | "entity"
  | "environmental";

export type ScreeningOutcome = "continue" | "hold" | "pass";

export type FindingLink = {
  label: string;
  url: string;
};

export type Finding = {
  key: string;
  label: string;
  category: FindingCategory;
  status: FindingStatus;
  /** Display value when status is found; null when not_found or unknown. */
  value: string | null;
  severity: FindingSeverity;
  source: string;
  sourceUrl: string;
  retrievedAt: string;
  /** Optional manual-assist / related links (e.g. clerk portals). */
  links?: FindingLink[];
};

export type ChecklistItem = {
  id: string;
  label: string;
  reason?: string;
};

export type Report = {
  address: string;
  findings: Finding[];
  outcome: ScreeningOutcome;
  /** Reasons for the outcome (rules engine fills these in PR 9). */
  outcomeReasons: string[];
  checklist: ChecklistItem[];
};

export const FINDING_CATEGORIES: readonly FindingCategory[] = [
  "structure",
  "reserves",
  "financial",
  "insurance",
  "litigation",
  "flood",
  "entity",
  "environmental",
] as const;

/** Core condo-screening categories shown expanded by default. */
export const PRIMARY_FINDING_CATEGORIES: readonly FindingCategory[] = [
  "structure",
  "reserves",
  "financial",
  "insurance",
  "litigation",
  "flood",
  "entity",
] as const;

export const CATEGORY_LABELS: Record<FindingCategory, string> = {
  structure: "Structure",
  reserves: "Reserves",
  financial: "Financial",
  insurance: "Insurance",
  litigation: "Litigation",
  flood: "Flood",
  entity: "Entity",
  environmental: "Environmental context",
};

export const OUTCOME_LABELS: Record<ScreeningOutcome, string> = {
  continue: "Continue",
  hold: "Hold",
  pass: "Pass",
};
