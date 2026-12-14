/**
 * DBPR SIRS filing provider — reads JSON snapshots under data/dbpr/sirs.
 *
 * Pre–July 2025 rows may include projectNumber, completion date, floors.
 * July 2025 onward rows are often existence-only (name/city).
 * Empty / missing snapshots → unknown (never treated as not filed).
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  nameSimilarity,
  normalizeCounty,
  normalizeName,
} from "@/lib/providers/dbpr/address";
import { sirsSnapshotDir } from "@/lib/providers/dbpr/paths";

export const DBPR_SIRS_SOURCE = "Florida DBPR SIRS Reporting Database";
export const DBPR_SIRS_SOURCE_URL =
  "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/condominiums-and-cooperatives-sirs-reporting/";

export class DbprSirsProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DbprSirsProviderError";
  }
}

export type SirsListPeriod = "pre_july_2025" | "july_2025_onward";

export type SirsFilingRecord = {
  projectNumber: string | null;
  associationName: string;
  city: string | null;
  county: string | null;
  completedDate: string | null;
  listPeriod: SirsListPeriod;
  floors: number | null;
  constructionYear: number | null;
};

export type SirsLookupResult = {
  status: "found" | "not_found" | "unknown";
  match: SirsFilingRecord | null;
  ambiguous: boolean;
  snapshotLoaded: boolean;
  snapshotAsOf: string | null;
  source: typeof DBPR_SIRS_SOURCE;
  sourceUrl: typeof DBPR_SIRS_SOURCE_URL;
  retrievedAt: string;
};

type SirsFilePayload = {
  listPeriod: SirsListPeriod;
  retrievedAt: string | null;
  rows: Array<{
    projectNumber?: string | null;
    associationName?: string | null;
    city?: string | null;
    county?: string | null;
    completedDate?: string | null;
    floors?: number | null;
    constructionYear?: number | null;
  }>;
};

type SirsMeta = {
  retrievedAt?: string | null;
};

const NAME_MATCH_MIN = 0.8;
const AMBIGUOUS_NAME_DELTA = 0.05;

let sirsCache:
  | {
      rows: SirsFilingRecord[];
      byProject: Map<string, SirsFilingRecord[]>;
      snapshotAsOf: string | null;
      loaded: boolean;
    }
  | null = null;

function readJson<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function loadPeriod(
  dir: string,
  filename: string,
  fallbackPeriod: SirsListPeriod,
): { rows: SirsFilingRecord[]; retrievedAt: string | null } {
  const payload = readJson<SirsFilePayload>(path.join(dir, filename));
  if (!payload) return { rows: [], retrievedAt: null };
  const listPeriod = payload.listPeriod ?? fallbackPeriod;
  const rows: SirsFilingRecord[] = [];
  for (const row of payload.rows ?? []) {
    const associationName = row.associationName?.trim();
    if (!associationName) continue;
    rows.push({
      projectNumber: row.projectNumber?.trim() || null,
      associationName,
      city: row.city?.trim() || null,
      county: row.county?.trim() || null,
      completedDate: row.completedDate?.trim() || null,
      listPeriod,
      floors: row.floors ?? null,
      constructionYear: row.constructionYear ?? null,
    });
  }
  return { rows, retrievedAt: payload.retrievedAt ?? null };
}

export function loadSirsSnapshots(cwd: string = process.cwd()): {
  rows: SirsFilingRecord[];
  byProject: Map<string, SirsFilingRecord[]>;
  snapshotAsOf: string | null;
  loaded: boolean;
} {
  if (sirsCache) return sirsCache;

  const dir = sirsSnapshotDir(cwd);
  const pre = loadPeriod(dir, "pre_july_2025.json", "pre_july_2025");
  const post = loadPeriod(dir, "july_2025_onward.json", "july_2025_onward");
  const meta = readJson<SirsMeta>(path.join(dir, "meta.json"));

  const rows = [...pre.rows, ...post.rows];
  const byProject = new Map<string, SirsFilingRecord[]>();
  for (const row of rows) {
    if (!row.projectNumber) continue;
    const key = row.projectNumber.toUpperCase();
    const list = byProject.get(key) ?? [];
    list.push(row);
    byProject.set(key, list);
  }

  const dates = [pre.retrievedAt, post.retrievedAt, meta?.retrievedAt ?? null]
    .filter((d): d is string => Boolean(d))
    .sort();
  const snapshotAsOf = dates.length > 0 ? dates[dates.length - 1] : null;

  sirsCache = {
    rows,
    byProject,
    snapshotAsOf,
    loaded: rows.length > 0,
  };
  return sirsCache;
}

export function clearSirsSnapshotCache(): void {
  sirsCache = null;
}

export type SirsLookupInput = {
  projectNumber?: string | null;
  associationName?: string | null;
  city?: string | null;
  county?: string | null;
};

/**
 * Look up a SIRS filing in local snapshots.
 * Empty snapshot → unknown. Loaded snapshot, no match → not_found.
 */
export async function lookupSirsFiling(
  input: SirsLookupInput,
  cwd: string = process.cwd(),
): Promise<SirsLookupResult> {
  const retrievedAt = new Date().toISOString();
  const snap = loadSirsSnapshots(cwd);
  const base: Omit<SirsLookupResult, "status"> = {
    match: null,
    ambiguous: false,
    snapshotLoaded: snap.loaded,
    snapshotAsOf: snap.snapshotAsOf,
    source: DBPR_SIRS_SOURCE,
    sourceUrl: DBPR_SIRS_SOURCE_URL,
    retrievedAt,
  };

  if (!snap.loaded) {
    return { ...base, status: "unknown" };
  }

  const projectNumber = input.projectNumber?.trim().toUpperCase() ?? "";
  if (projectNumber) {
    const hits = snap.byProject.get(projectNumber) ?? [];
    if (hits.length === 1) {
      return { ...base, status: "found", match: hits[0] };
    }
    if (hits.length > 1) {
      // Prefer the row with a completion date when several list rows share a license.
      const withDate = hits.find((h) => h.completedDate);
      return {
        ...base,
        status: "found",
        match: withDate ?? hits[0],
      };
    }
  }

  const name = input.associationName?.trim() ?? "";
  if (!name || !normalizeName(name)) {
    // Without a project number or usable name we cannot assert absence.
    return { ...base, status: "unknown" };
  }

  const countyKey = normalizeCounty(input.county);
  const cityKey = (input.city ?? "").trim().toUpperCase();

  type Scored = { row: SirsFilingRecord; score: number };
  const scored: Scored[] = [];
  for (const row of snap.rows) {
    let score = nameSimilarity(name, row.associationName);
    if (score < NAME_MATCH_MIN) continue;
    if (countyKey && row.county) {
      if (normalizeCounty(row.county) === countyKey) score += 0.05;
      else continue;
    }
    if (cityKey && row.city) {
      if (row.city.trim().toUpperCase() === cityKey) score += 0.05;
    }
    scored.push({ row, score });
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) {
    return { ...base, status: "not_found" };
  }

  const best = scored[0];
  const second = scored[1];
  if (second && best.score - second.score < AMBIGUOUS_NAME_DELTA) {
    return { ...base, status: "unknown", ambiguous: true };
  }

  return { ...base, status: "found", match: best.row };
}
