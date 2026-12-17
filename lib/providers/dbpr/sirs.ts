/**
 * DBPR SIRS filing provider — reads JSON snapshots under data/dbpr/sirs.
 *
 * Qlik exports (Cloudflare-gated):
 * - Pre–July 2025: association/project name, city, county (no PR# / completion date
 *   in the public sheet we export)
 * - July 2025 onward: existence-only (name/city/county)
 * Empty / missing snapshots → unknown (never treated as not filed).
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  nameSimilarity,
  normalizeCityName,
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
  projectName: string | null;
  city: string | null;
  county: string | null;
  completedDate: string | null;
  listPeriod: SirsListPeriod;
  floors: number | null;
  constructionYear: number | null;
};

export type SirsMatchMethod = "project_number" | "name";

export type SirsLookupResult = {
  status: "found" | "not_found" | "unknown";
  match: SirsFilingRecord | null;
  /** How a found row was selected; null when not found / unknown. */
  matchedBy: SirsMatchMethod | null;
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
    projectName?: string | null;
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

/** Strip trailing ", FL" / state noise from Qlik city cells. */
export function normalizeSirsCity(city: string | null | undefined): string | null {
  if (!city) return null;
  const cleaned = city
    .trim()
    .replace(/,\s*FL(ORIDA)?\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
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
      projectName: row.projectName?.trim() || null,
      city: normalizeSirsCity(row.city),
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
  /** Extra names to try (e.g. DBPR condo project name alongside managing entity). */
  alternateNames?: Array<string | null | undefined>;
  city?: string | null;
  county?: string | null;
};

function queryNames(input: SirsLookupInput): string[] {
  const names = [input.associationName, ...(input.alternateNames ?? [])]
    .map((n) => n?.trim() ?? "")
    .filter((n) => n.length > 0 && Boolean(normalizeName(n)));
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of names) {
    const key = normalizeName(name);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique;
}

function bestNameScore(query: string, row: SirsFilingRecord): number {
  const againstAssoc = nameSimilarity(query, row.associationName);
  const againstProject = row.projectName
    ? nameSimilarity(query, row.projectName)
    : 0;
  return Math.max(againstAssoc, againstProject);
}

function bestScoreAcrossQueries(
  queries: string[],
  row: SirsFilingRecord,
): number {
  let best = 0;
  for (const query of queries) {
    best = Math.max(best, bestNameScore(query, row));
  }
  return best;
}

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
    matchedBy: null,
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
      return {
        ...base,
        status: "found",
        match: hits[0],
        matchedBy: "project_number",
      };
    }
    if (hits.length > 1) {
      const withDate = hits.find((h) => h.completedDate);
      return {
        ...base,
        status: "found",
        match: withDate ?? hits[0],
        matchedBy: "project_number",
      };
    }
  }

  const names = queryNames(input);
  if (names.length === 0) {
    return { ...base, status: "unknown" };
  }

  const countyKey = normalizeCounty(input.county);
  const cityKey = normalizeCityName(normalizeSirsCity(input.city));

  type Scored = { row: SirsFilingRecord; score: number };
  const scored: Scored[] = [];
  for (const row of snap.rows) {
    let score = bestScoreAcrossQueries(names, row);
    if (score < NAME_MATCH_MIN) continue;
    if (countyKey && row.county) {
      if (normalizeCounty(row.county) === countyKey) score += 0.05;
      else continue;
    }
    if (cityKey && row.city) {
      if (normalizeCityName(row.city) === cityKey) score += 0.05;
    }
    scored.push({ row, score });
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) {
    return { ...base, status: "not_found" };
  }

  // Collapse duplicate association rows before the ambiguity check so two
  // copies of the same wrong/right phase do not look like a unique winner.
  const deduped: Scored[] = [];
  const seenAssoc = new Set<string>();
  for (const item of scored) {
    const key = normalizeName(item.row.associationName);
    if (seenAssoc.has(key)) continue;
    seenAssoc.add(key);
    deduped.push(item);
  }

  const best = deduped[0]!;
  const second = deduped[1];
  if (second && best.score - second.score < AMBIGUOUS_NAME_DELTA) {
    return { ...base, status: "unknown", ambiguous: true };
  }

  return {
    ...base,
    status: "found",
    match: best.row,
    matchedBy: "name",
  };
}
