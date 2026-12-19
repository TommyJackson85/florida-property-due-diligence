/**
 * Paths that use raw upstream extracts (`raw_snapshot_in_repo` or
 * `raw_snapshot_local`). Counsel must clear commercial redistribution —
 * see `data/NOTICE.md`. Raw extracts are gitignored and are not served.
 */

import { SOURCE_REGISTER, type SourceRegisterEntry } from "./source-register";

/** Repo-relative notice that covers all raw snapshot trees. */
export const SNAPSHOT_REDISTRIBUTION_NOTICE_PATH = "data/NOTICE.md";

export type SnapshotRedistributionEntry = {
  sourceId: string;
  name: string;
  risk: SourceRegisterEntry["risk"];
  /** Data directories listed on the source-register entry. */
  dataPaths: string[];
  commercialUse: SourceRegisterEntry["commercialUse"];
};

function dataPathsFromCodeRefs(codeRefs: readonly string[]): string[] {
  return codeRefs.filter(
    (ref) => ref.startsWith("data/") && (ref.endsWith("/") || !ref.includes(".")),
  );
}

/** Every register row that uses raw extracts, in-repo or local-only. */
export function snapshotRedistributionEntries(): SnapshotRedistributionEntry[] {
  return SOURCE_REGISTER.filter(
    (entry) =>
      entry.redistribution === "raw_snapshot_in_repo" ||
      entry.redistribution === "raw_snapshot_local",
  ).map((entry) => ({
    sourceId: entry.id,
    name: entry.name,
    risk: entry.risk,
    dataPaths: dataPathsFromCodeRefs(entry.codeRefs),
    commercialUse: entry.commercialUse,
  }));
}

/** True when commercial redistribution is still unverified for any raw snapshot. */
export function snapshotRedistributionUncleared(): boolean {
  return snapshotRedistributionEntries().some(
    (entry) => entry.commercialUse !== "yes",
  );
}
