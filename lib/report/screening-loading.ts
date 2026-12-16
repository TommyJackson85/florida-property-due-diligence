/**
 * Pure helpers for screening lookup progress copy.
 * Stages are UX guidance only — not live provider telemetry.
 */

export type ScreeningLoadingStage = {
  /** Elapsed ms before this label becomes active. */
  afterMs: number;
  label: string;
};

/** Ordered stages for a typical Florida screening (~45s core + env). */
export const SCREENING_LOADING_STAGES: readonly ScreeningLoadingStage[] = [
  { afterMs: 0, label: "Geocoding address…" },
  { afterMs: 3_000, label: "Pulling parcel and building facts…" },
  { afterMs: 8_000, label: "Checking DBPR condo / SIRS…" },
  {
    afterMs: 15_000,
    label: "Flood zone, association standing, and litigation assists…",
  },
  { afterMs: 25_000, label: "Scoring outcome and building checklist…" },
  {
    afterMs: 35_000,
    label: "Still working — public sources can take up to about 45 seconds…",
  },
] as const;

export function screeningStageAt(elapsedMs: number): string {
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  let label = SCREENING_LOADING_STAGES[0]?.label ?? "Running screening lookup…";
  for (const stage of SCREENING_LOADING_STAGES) {
    if (elapsed >= stage.afterMs) label = stage.label;
  }
  return label;
}
