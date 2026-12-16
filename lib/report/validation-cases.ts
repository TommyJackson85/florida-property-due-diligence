/**
 * Curated real-building validation cases for condo screening (PR 12).
 * Expectations are soft structural checks — not underwriting gold standards.
 */

import type { FindingStatus, ScreeningOutcome } from "@/lib/types/report";

export type ValidationExpectation = {
  /** Lookup must succeed (Florida gate + geocode + report assembly). */
  ok?: boolean;
  /** Substring match against the fail-closed error message when ok=false. */
  errorIncludes?: string;
  /** Allowed screening outcomes when ok=true. */
  outcomes?: ScreeningOutcome[];
  /** Expected Finding.status for specific keys. */
  findingStatus?: Partial<Record<string, FindingStatus | FindingStatus[]>>;
  /** Flood finding value must include one of these substrings (case-insensitive). */
  floodValueIncludesAny?: string[];
  /** DBPR condo finding value must include one of these substrings. */
  dbprValueIncludesAny?: string[];
  /** Checklist must be non-empty when true. */
  checklistNonEmpty?: boolean;
};

export type ValidationCase = {
  id: string;
  label: string;
  address: string;
  notes: string;
  expect: ValidationExpectation;
};

/**
 * Diverse Florida (plus one out-of-state control) addresses used for the
 * live validation run. Keep this list small — each case hits live geocoders /
 * FEMA / local snapshots.
 */
export const VALIDATION_CASES: readonly ValidationCase[] = [
  {
    id: "murano-grande-miami-beach",
    label: "Murano Grande (Miami Beach waterfront)",
    address: "40 Alton Road, Miami Beach, FL",
    notes:
      "Known coastal SFHA condo used throughout the roadmap demos; expect Hold.",
    expect: {
      ok: true,
      outcomes: ["hold", "pass"],
      findingStatus: {
        dbpr_condo_project: "found",
        association_standing: "found",
        flood_zone: "found",
      },
      floodValueIncludesAny: ["AE", "VE", "SFHA", "A"],
      dbprValueIncludesAny: ["MURANO"],
      checklistNonEmpty: true,
    },
  },
  {
    id: "shores-long-bayou-st-pete",
    label: "Shores of Long Bayou VI (Pinellas)",
    address: "6551 Shoreline Drive, St. Petersburg, FL 33708",
    notes:
      "Gulf-coast Pinellas condo from the CW DBPR extract. Phase VI has no SIRS row — must not false-match phase IV.",
    expect: {
      ok: true,
      outcomes: ["continue", "hold", "pass"],
      findingStatus: {
        dbpr_condo_project: "found",
        sirs_filing: "not_found",
        association_standing: "found",
        flood_zone: "found",
      },
      dbprValueIncludesAny: ["LONG BAYOU", "SHORES"],
      checklistNonEmpty: true,
    },
  },
  {
    id: "courtyards-orlando",
    label: "Courtyards of College Park (Orlando)",
    address: "226 Orlando Street, Orlando, FL 32806",
    notes:
      "Inland Central Florida condo — Sunbiz active-nonprofit miss is expected (not a false match).",
    expect: {
      ok: true,
      outcomes: ["continue", "hold", "pass"],
      findingStatus: {
        dbpr_condo_project: "found",
        association_standing: "not_found",
        flood_zone: "found",
      },
      dbprValueIncludesAny: ["COURTYARD", "COLLEGE PARK"],
      checklistNonEmpty: true,
    },
  },
  {
    id: "pier-point-st-augustine-beach",
    label: "Pier Point South (St. Augustine Beach)",
    address: "390 A1A Beach Blvd, St. Augustine Beach, FL 32080",
    notes: "Northeast Florida coastal condo from the NF DBPR extract.",
    expect: {
      ok: true,
      outcomes: ["continue", "hold", "pass"],
      findingStatus: {
        dbpr_condo_project: "found",
        association_standing: "found",
        flood_zone: "found",
      },
      dbprValueIncludesAny: ["PIER POINT", "PIER"],
      checklistNonEmpty: true,
    },
  },
  {
    id: "camelot-ambiguous-miami",
    label: "Camelot One/Two/Three shared address (Miami)",
    address: "9280 SW 150th Ave, Miami, FL 33196",
    notes:
      "Multi-project shared street address — DBPR match must stay unknown/ambiguous.",
    expect: {
      ok: true,
      outcomes: ["hold", "pass"],
      findingStatus: {
        dbpr_condo_project: ["unknown", "not_found"],
        flood_zone: "found",
      },
      checklistNonEmpty: true,
    },
  },
  {
    id: "downtown-miami-control",
    label: "Downtown Miami control (Century Plaza area)",
    address: "100 SE 2nd St, Miami, FL",
    notes:
      "Century Plaza control — must not false-match Romont Gardens Andover G (100 NW 204th).",
    expect: {
      ok: true,
      outcomes: ["continue", "hold", "pass"],
      findingStatus: {
        dbpr_condo_project: "not_found",
        flood_zone: "found",
      },
      checklistNonEmpty: true,
    },
  },
  {
    id: "out-of-state-ny",
    label: "Out-of-state control (New York)",
    address: "350 5th Ave, New York, NY",
    notes: "Florida-only gate must fail closed — no scored report.",
    expect: {
      ok: false,
      errorIncludes: "Florida",
    },
  },
] as const;
