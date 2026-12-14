import path from "node:path";

/** Repo-root data directory for Sunbiz standing snapshots. */
export function sunbizDataRoot(cwd: string = process.cwd()): string {
  return path.join(cwd, "data", "sunbiz");
}

export function sunbizEntitiesPath(cwd?: string): string {
  return path.join(sunbizDataRoot(cwd), "entities.json");
}

export function sunbizMetaPath(cwd?: string): string {
  return path.join(sunbizDataRoot(cwd), "meta.json");
}
