import path from "node:path";

/** Repo-root data directory for DBPR snapshots (CSV + JSON). */
export function dbprDataRoot(cwd: string = process.cwd()): string {
  return path.join(cwd, "data", "dbpr");
}

export function condoSnapshotDir(cwd?: string): string {
  return path.join(dbprDataRoot(cwd), "condo");
}

export function sirsSnapshotDir(cwd?: string): string {
  return path.join(dbprDataRoot(cwd), "sirs");
}

export function dbprManifestPath(cwd?: string): string {
  return path.join(dbprDataRoot(cwd), "manifest.json");
}

/** Official regional extract filenames (case as published by DBPR). */
export const CONDO_REGION_FILES = [
  "Condo_MD.csv",
  "condo_PB.csv",
  "Condo_NF.csv",
  "Condo_CW.csv",
  "condo_CE.csv",
] as const;

export type CondoRegionFile = (typeof CONDO_REGION_FILES)[number];
