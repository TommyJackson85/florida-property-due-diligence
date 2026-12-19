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

/** How strongly the screening matched this finding to the address / entity. */
export type MatchConfidence = "high" | "medium" | "low";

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
  /** Plain-language how this row was matched (address, name, polygon, etc.). */
  matchMethod?: string | null;
  /**
   * Match strength for the evidence panel.
   * `low` must never remain `found` — see `enforceLowConfidenceNeverFound`.
   */
  matchConfidence?: MatchConfidence | null;
};

export type ChecklistItem = {
  id: string;
  label: string;
  reason?: string;
};

/** WGS84 coordinates for the geocoded screening address. */
export type ReportLocation = {
  lat: number;
  lon: number;
};

/**
 * GeoJSON polygon/multipolygon for report map overlays.
 * Null when unknown / not retrieved — map shows the pin only.
 */
export type ReportPolygonGeoJson = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

/** @deprecated Prefer ReportPolygonGeoJson — kept as an alias for flood overlays. */
export type FloodZoneGeoJson = ReportPolygonGeoJson;

/** Local data-snapshot dates that feed screening (null when unavailable). */
export type ReportDataSnapshots = {
  dbprCondo: string | null;
  dbprSirs: string | null;
  sunbiz: string | null;
};

/** Audit trail for reproducibility — same inputs → same contentHash / reportId. */
export type ReportAudit = {
  rulesVersion: string;
  snapshots: ReportDataSnapshots;
  /** SHA-256 hex of the canonical screening payload (excludes wall-clock generatedAt). */
  contentHash: string;
  /** Display timestamp; not part of contentHash. */
  generatedAt: string;
  /**
   * Operator compliance flags (licence / redistribution notices).
   * Not part of contentHash — product-policy text, not screening inputs.
   */
  complianceNotes?: string[];
};

/** Machine-readable rule trigger that contributed to continue / hold / pass. */
export type OutcomeTrigger = {
  ruleId: string;
  findingKey?: string;
  findingLabel?: string;
  detail: string;
};

/** Census geocoder provenance for the screening address pin. */
export type ReportGeocode = {
  /** Address string sent to the geocoder (after input normalize). */
  queryAddress: string;
  /** Matched address returned by the geocoder (also mirrored on Report.address). */
  matchedAddress: string;
  source: string;
  sourceUrl: string;
};

export type Report = {
  address: string;
  findings: Finding[];
  outcome: ScreeningOutcome;
  /** Reasons for the outcome (rules engine fills these in PR 9). */
  outcomeReasons: string[];
  /**
   * Structured “why this outcome” triggers from the rules engine.
   * Empty on legacy fixtures until finalizeAudit runs.
   */
  whyOutcome: OutcomeTrigger[];
  /** Deterministic screening ID derived from contentHash. */
  reportId: string;
  audit: ReportAudit;
  checklist: ChecklistItem[];
  /**
   * Geocoder query vs matched address for confirmation.
   * Null on skeleton / failed lookups — never implies title/survey verification.
   */
  geocode?: ReportGeocode | null;
  /** Geocoded point for the report map; null on skeleton / failed lookups. */
  location?: ReportLocation | null;
  /** Optional FEMA zone outline for the map; null if unavailable. */
  floodZoneGeometry?: ReportPolygonGeoJson | null;
  /** Optional DOR cadastral parcel outline for the map; null if unavailable. */
  parcelGeometry?: ReportPolygonGeoJson | null;
  /** Optional Know Your Zone evacuation polygon; null if unavailable. */
  evacZoneGeometry?: ReportPolygonGeoJson | null;
  /** Optional nearest NWI wetland polygon (≤0.5 mi); null if unavailable. */
  wetlandGeometry?: ReportPolygonGeoJson | null;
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

/**
 * User-facing screening labels — not clearance, underwriting, or advice.
 * Machine keys stay continue / hold / pass.
 */
export const OUTCOME_LABELS: Record<ScreeningOutcome, string> = {
  continue: "No screened issues found in checked sources. Not a clearance.",
  hold: "Needs document review",
  pass: "Material blockers on this screen",
};
