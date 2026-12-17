import type {
  Finding,
  FindingCategory,
  FindingSeverity,
  FindingStatus,
} from "@/lib/types/report";

export type PlaceholderFindingInput = {
  key: string;
  label: string;
  category: FindingCategory;
  /** Defaults to unknown — never invent a found/safe value. */
  status?: FindingStatus;
  value?: string | null;
  severity?: FindingSeverity;
  source?: string;
  sourceUrl?: string;
  retrievedAt?: string;
};

const DEFAULT_SOURCE = "Not yet queried";
const DEFAULT_SOURCE_URL = "";

/**
 * Build a Finding with explicit provenance fields.
 * Missing evidence defaults to status `unknown` (never treated as safe).
 */
export function createPlaceholderFinding(
  input: PlaceholderFindingInput,
): Finding {
  const status = input.status ?? "unknown";

  return {
    key: input.key,
    label: input.label,
    category: input.category,
    status,
    value: input.value ?? null,
    severity: input.severity ?? "info",
    source: input.source ?? DEFAULT_SOURCE,
    sourceUrl: input.sourceUrl ?? DEFAULT_SOURCE_URL,
    retrievedAt: input.retrievedAt ?? new Date(0).toISOString(),
  };
}

/** Skeleton keys used until providers/rules land in later PRs. */
export const SKELETON_FINDING_SPECS: readonly PlaceholderFindingInput[] = [
  {
    key: "milestone_inspection",
    label: "Milestone inspection estimate",
    category: "structure",
  },
  {
    key: "year_built",
    label: "Year built",
    category: "structure",
  },
  {
    key: "stories",
    label: "Stories",
    category: "structure",
  },
  {
    key: "property_use",
    label: "Property use",
    category: "structure",
  },
  {
    key: "sirs_filing",
    label: "SIRS filing",
    category: "reserves",
  },
  {
    key: "dbpr_condo_project",
    label: "DBPR condo project",
    category: "entity",
  },
  {
    key: "special_assessment",
    label: "Special assessments",
    category: "financial",
  },
  {
    key: "assessed_value",
    label: "Assessed value (just value)",
    category: "financial",
  },
  {
    key: "last_sale",
    label: "Last sale",
    category: "financial",
  },
  {
    key: "association_dues",
    label: "Current association dues",
    category: "financial",
  },
  {
    key: "master_insurance",
    label: "Master insurance policy",
    category: "insurance",
  },
  {
    key: "litigation",
    label: "Association litigation",
    category: "litigation",
  },
  {
    key: "flood_zone",
    label: "FEMA flood zone",
    category: "flood",
  },
  {
    key: "evacuation_zone",
    label: "Hurricane evacuation zone",
    category: "flood",
  },
  {
    key: "wind_design",
    label: "Wind design / HVHZ",
    category: "structure",
  },
  {
    key: "association_standing",
    label: "Association entity standing",
    category: "entity",
  },
] as const;

/**
 * Pure helper: one unknown Finding per skeleton key.
 * No network calls.
 */
export function buildSkeletonFindings(
  retrievedAt: string = new Date(0).toISOString(),
): Finding[] {
  return SKELETON_FINDING_SPECS.map((spec) =>
    createPlaceholderFinding({
      ...spec,
      status: "unknown",
      value: null,
      severity: "info",
      retrievedAt,
    }),
  );
}

export function groupFindingsByCategory(
  findings: Finding[],
): Record<FindingCategory, Finding[]> {
  const groups: Record<FindingCategory, Finding[]> = {
    structure: [],
    reserves: [],
    financial: [],
    insurance: [],
    litigation: [],
    flood: [],
    entity: [],
    environmental: [],
  };

  for (const finding of findings) {
    groups[finding.category].push(finding);
  }

  return groups;
}
