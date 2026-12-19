import { OUTCOME_LABELS } from "@/lib/types/report";

/** Shown under the outcome label on the report UI and PDF. */
export const OUTCOME_SCREENING_NOTE =
  `Screening only — “${OUTCOME_LABELS.continue}” is not a clean bill of health. These labels are not legal, financial, or insurance advice.`;

/** Shared screening disclaimer — UI footer and PDF export. */
export const REPORT_DISCLAIMER =
  `Screening result based on public records for Florida addresses only. Informational only — not legal, financial, or insurance advice. Outcome labels (${OUTCOME_LABELS.continue} / ${OUTCOME_LABELS.hold} / ${OUTCOME_LABELS.pass}) are screening labels only — not clearance or underwriting. Uses FEMA NFHL, Florida DOR cadastral, DBPR condo/SIRS extracts, and Sunbiz quarterly nonprofit data; not endorsed by FEMA, FDOR, DBPR, or the Florida Division of Corporations. Verify with a licensed professional.`;
