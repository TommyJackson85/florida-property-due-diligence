/**
 * DBPR condominium registry provider — reads weekly CSV snapshots under data/dbpr/condo.
 */

import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import path from "node:path";
import {
  nameSimilarity,
  normalizeAddressLine,
  normalizeCounty,
  streetCoreTokens,
  streetsCompatible,
  tokenOverlapScore,
} from "@/lib/providers/dbpr/address";
import {
  CONDO_REGION_FILES,
  condoSnapshotDir,
  dbprManifestPath,
  type CondoRegionFile,
} from "@/lib/providers/dbpr/paths";

export const DBPR_CONDO_SOURCE =
  "Florida DBPR condominium public records extract";
export const DBPR_CONDO_SOURCE_URL =
  "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/";

export class DbprCondoProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DbprCondoProviderError";
  }
}

export type DbprCondoProject = {
  projectNumber: string;
  fileNumber: string | null;
  condoName: string;
  county: string;
  streetCityStateZip: string;
  units: number | null;
  recordedDate: string | null;
  primaryStatus: string | null;
  secondaryStatus: string | null;
  managingEntityNumber: string | null;
  managingEntityName: string | null;
  regionFile: CondoRegionFile;
};

export type DbprCondoLookupResult = {
  status: "found" | "not_found" | "unknown";
  match: DbprCondoProject | null;
  /** Set when multiple projects score similarly. */
  ambiguous: boolean;
  candidatesConsidered: number;
  regionLoaded: boolean;
  snapshotAsOf: string | null;
  source: typeof DBPR_CONDO_SOURCE;
  sourceUrl: typeof DBPR_CONDO_SOURCE_URL;
  retrievedAt: string;
};

type ManifestFile = {
  name: string;
  rowCount: number;
  counties: string[];
};

type Manifest = {
  retrievedAt?: string | null;
  files?: ManifestFile[];
};

type IndexedProject = DbprCondoProject & {
  houseNumber: string | null;
  addressTokens: string[];
  countyKey: string;
};

const MIN_STREET_SCORE = 0.45;
const AMBIGUOUS_DELTA = 0.08;

let cache:
  | {
      projects: IndexedProject[];
      byCounty: Map<string, IndexedProject[]>;
      countiesPresent: Set<string>;
      snapshotAsOf: string | null;
    }
  | null = null;

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function toInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) ? n : null;
}

function emptyToNull(raw: string | undefined): string | null {
  const v = raw?.trim() ?? "";
  return v ? v : null;
}

async function loadRegionFile(
  filePath: string,
  regionFile: CondoRegionFile,
): Promise<IndexedProject[]> {
  if (!existsSync(filePath)) return [];

  const stream = createReadStream(filePath, { encoding: "utf8" });
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  let header: string[] | null = null;
  const projects: IndexedProject[] = [];

  for await (const line of rl) {
    if (!line.trim()) continue;
    const cols = parseCsvLine(line.replace(/^\uFEFF/, ""));
    if (!header) {
      header = cols.map((c) => c.trim());
      continue;
    }
    const row: Record<string, string> = {};
    header.forEach((key, idx) => {
      row[key] = cols[idx] ?? "";
    });

    const condoName = emptyToNull(row["Condo Name"]);
    const projectNumber = emptyToNull(row["Project Number"]);
    if (!condoName || !projectNumber) continue;

    const streetCityStateZip = emptyToNull(row["Street City State Zip"]) ?? "";
    const parsed = normalizeAddressLine(streetCityStateZip);
    const county = emptyToNull(row["County"]) ?? "";

    projects.push({
      projectNumber,
      fileNumber: emptyToNull(row["File Number"]),
      condoName,
      county,
      streetCityStateZip,
      units: toInt(row["Units"]),
      recordedDate: emptyToNull(row["Recorded Date"]),
      primaryStatus: emptyToNull(row["Primary Status"]),
      secondaryStatus: emptyToNull(row["Secondary Status"]),
      managingEntityNumber: emptyToNull(row["Managing Entity Number"]),
      managingEntityName: emptyToNull(row["Managing Entity Name"]),
      regionFile,
      houseNumber: parsed.houseNumber,
      addressTokens: parsed.tokens,
      countyKey: normalizeCounty(county),
    });
  }

  return projects;
}

function readManifest(cwd?: string): Manifest | null {
  const p = dbprManifestPath(cwd);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8")) as Manifest;
  } catch {
    return null;
  }
}

/** Load (and cache) all regional condo CSV snapshots. */
export async function loadCondoRegistry(
  cwd: string = process.cwd(),
): Promise<{
  projects: IndexedProject[];
  byCounty: Map<string, IndexedProject[]>;
  countiesPresent: Set<string>;
  snapshotAsOf: string | null;
}> {
  if (cache) return cache;

  const dir = condoSnapshotDir(cwd);
  const projects: IndexedProject[] = [];
  for (const name of CONDO_REGION_FILES) {
    const filePath = path.join(dir, name);
    const rows = await loadRegionFile(filePath, name);
    projects.push(...rows);
  }

  const byCounty = new Map<string, IndexedProject[]>();
  for (const project of projects) {
    if (!project.countyKey) continue;
    const list = byCounty.get(project.countyKey) ?? [];
    list.push(project);
    byCounty.set(project.countyKey, list);
  }

  const manifest = readManifest(cwd);
  cache = {
    projects,
    byCounty,
    countiesPresent: new Set(byCounty.keys()),
    snapshotAsOf: manifest?.retrievedAt ?? null,
  };
  return cache;
}

/** Test helper — clear in-memory registry cache. */
export function clearCondoRegistryCache(): void {
  cache = null;
}

export type CondoLookupInput = {
  address: string;
  county?: string | null;
  /** Optional condo / association name hint from another source. */
  nameHint?: string | null;
};

type Scored = { project: IndexedProject; score: number };

function scoreCandidate(
  project: IndexedProject,
  query: ReturnType<typeof normalizeAddressLine>,
  nameHint: string | null | undefined,
): number | null {
  if (!query.houseNumber || !project.houseNumber) return null;
  if (query.houseNumber !== project.houseNumber) return null;

  if (!streetsCompatible(query.tokens, project.addressTokens)) return null;

  const streetScore = tokenOverlapScore(
    streetCoreTokens(query.tokens),
    streetCoreTokens(project.addressTokens),
  );
  if (streetScore < MIN_STREET_SCORE) return null;

  let score = streetScore;
  if (nameHint) {
    const nameScore = nameSimilarity(nameHint, project.condoName);
    score += nameScore * 0.25;
  }
  return score;
}

/**
 * Match an address to a DBPR condominium project from local CSV snapshots.
 * Missing regional coverage → unknown. Loaded region, no match → not_found.
 */
export async function lookupDbprCondoProject(
  input: CondoLookupInput,
  cwd: string = process.cwd(),
): Promise<DbprCondoLookupResult> {
  const retrievedAt = new Date().toISOString();
  const registry = await loadCondoRegistry(cwd);
  const query = normalizeAddressLine(input.address);
  const countyKey = normalizeCounty(input.county);

  const base: Omit<DbprCondoLookupResult, "status" | "regionLoaded"> = {
    match: null,
    ambiguous: false,
    candidatesConsidered: 0,
    snapshotAsOf: registry.snapshotAsOf,
    source: DBPR_CONDO_SOURCE,
    sourceUrl: DBPR_CONDO_SOURCE_URL,
    retrievedAt,
  };

  if (registry.projects.length === 0) {
    return { ...base, status: "unknown", regionLoaded: false };
  }

  if (countyKey && !registry.countiesPresent.has(countyKey)) {
    return { ...base, status: "unknown", regionLoaded: false };
  }

  const pool =
    countyKey && registry.byCounty.has(countyKey)
      ? (registry.byCounty.get(countyKey) as IndexedProject[])
      : registry.projects;

  const scored: Scored[] = [];
  for (const project of pool) {
    const score = scoreCandidate(project, query, input.nameHint);
    if (score == null) continue;
    scored.push({ project, score });
  }

  scored.sort((a, b) => b.score - a.score);
  base.candidatesConsidered = scored.length;

  if (scored.length === 0) {
    return { ...base, status: "not_found", regionLoaded: true };
  }

  const best = scored[0];
  const second = scored[1];
  if (second && best.score - second.score < AMBIGUOUS_DELTA) {
    // Same complex / phased projects often share an address — prefer unique project only when clearly ahead.
    const sameAddress =
      best.project.streetCityStateZip === second.project.streetCityStateZip;
    if (sameAddress) {
      return {
        ...base,
        status: "unknown",
        ambiguous: true,
        regionLoaded: true,
      };
    }
    return {
      ...base,
      status: "unknown",
      ambiguous: true,
      regionLoaded: true,
    };
  }

  return {
    ...base,
    status: "found",
    match: stripIndexFields(best.project),
    regionLoaded: true,
  };
}

/** Drop matcher-only index fields before returning a public project row. */
function stripIndexFields(project: IndexedProject): DbprCondoProject {
  return {
    projectNumber: project.projectNumber,
    fileNumber: project.fileNumber,
    condoName: project.condoName,
    county: project.county,
    streetCityStateZip: project.streetCityStateZip,
    units: project.units,
    recordedDate: project.recordedDate,
    primaryStatus: project.primaryStatus,
    secondaryStatus: project.secondaryStatus,
    managingEntityNumber: project.managingEntityNumber,
    managingEntityName: project.managingEntityName,
    regionFile: project.regionFile,
  };
}
