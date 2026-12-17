/**
 * Sunbiz association standing provider — reads quarterly nonprofit snapshots
 * under data/sunbiz (active DOMNP filtered to DBPR managing-entity names).
 *
 * Live search.sunbiz.org is Cloudflare-gated; quarterly SFTP npcordata.zip is
 * the refresh path. Quarterly extracts are active-only.
 */

import { existsSync, readFileSync } from "node:fs";
import {
  nameSimilarity,
  normalizeName,
} from "@/lib/providers/dbpr/address";
import {
  sunbizEntitiesPath,
  sunbizMetaPath,
} from "@/lib/providers/sunbiz/paths";

export const SUNBIZ_SOURCE =
  "Florida Division of Corporations (Sunbiz) quarterly nonprofit corporate data";
export const SUNBIZ_SOURCE_URL = "https://search.sunbiz.org/";

export class SunbizProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SunbizProviderError";
  }
}

export type SunbizAnnualReport = {
  year: number;
  filed: string | null;
};

export type SunbizEntityRecord = {
  documentNumber: string;
  entityName: string;
  status: string;
  filingType: string;
  fileDate: string | null;
  lastTransactionDate: string | null;
  annualReports: SunbizAnnualReport[];
};

export type SunbizLookupResult = {
  status: "found" | "not_found" | "unknown";
  match: SunbizEntityRecord | null;
  /** Best name-similarity score when status is found; null otherwise. */
  matchScore: number | null;
  ambiguous: boolean;
  snapshotLoaded: boolean;
  snapshotAsOf: string | null;
  queryName: string | null;
  source: typeof SUNBIZ_SOURCE;
  sourceUrl: typeof SUNBIZ_SOURCE_URL;
  retrievedAt: string;
};

type EntitiesPayload = {
  retrievedAt?: string | null;
  quarterlyAsOf?: string | null;
  entities?: SunbizEntityRecord[];
};

type MetaPayload = {
  retrievedAt?: string | null;
  quarterlyAsOf?: string | null;
};

const NAME_MATCH_MIN = 0.86;
const AMBIGUOUS_NAME_DELTA = 0.05;

let cache:
  | {
      byNorm: Map<string, SunbizEntityRecord[]>;
      all: SunbizEntityRecord[];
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

export function clearSunbizSnapshotCache(): void {
  cache = null;
}

function loadSnapshot(cwd?: string): NonNullable<typeof cache> {
  if (cache) return cache;

  const payload = readJson<EntitiesPayload>(sunbizEntitiesPath(cwd));
  const meta = readJson<MetaPayload>(sunbizMetaPath(cwd));
  const entities = payload?.entities ?? [];
  const byNorm = new Map<string, SunbizEntityRecord[]>();

  for (const entity of entities) {
    const key = normalizeName(entity.entityName);
    if (!key) continue;
    const list = byNorm.get(key) ?? [];
    list.push(entity);
    byNorm.set(key, list);
  }

  const snapshotAsOf =
    payload?.retrievedAt ??
    meta?.retrievedAt ??
    payload?.quarterlyAsOf ??
    meta?.quarterlyAsOf ??
    null;

  cache = {
    byNorm,
    all: entities,
    snapshotAsOf,
    loaded: entities.length > 0,
  };
  return cache;
}

/**
 * Public search URL for a document number or entity name (no officer PII).
 */
export function sunbizSearchUrl(
  documentNumberOrName: string | null | undefined,
): string {
  const term = documentNumberOrName?.trim();
  if (!term) return SUNBIZ_SOURCE_URL;
  return `${SUNBIZ_SOURCE_URL}Inquiry/CorporationSearch/SearchResults?inquiryType=EntityName&searchTerm=${encodeURIComponent(term)}`;
}

export type SunbizLookupInput = {
  /** Prefer DBPR managing entity name. */
  entityName?: string | null;
  /** Optional fallback (e.g. condo project name). */
  fallbackName?: string | null;
  /** Extra names to score (same role as SIRS alternateNames). */
  alternateNames?: Array<string | null | undefined>;
  cwd?: string;
};

function queryNames(input: SunbizLookupInput): string[] {
  const names = [
    input.entityName,
    input.fallbackName,
    ...(input.alternateNames ?? []),
  ]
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

function scoreCandidates(
  query: string,
  snapshot: NonNullable<typeof cache>,
): Array<{ entity: SunbizEntityRecord; score: number }> {
  const key = normalizeName(query);
  if (!key) return [];

  const exact = snapshot.byNorm.get(key);
  if (exact && exact.length > 0) {
    return exact.map((entity) => ({ entity, score: 1 }));
  }

  const scored: Array<{ entity: SunbizEntityRecord; score: number }> = [];
  for (const entity of snapshot.all) {
    const score = nameSimilarity(query, entity.entityName);
    if (score >= NAME_MATCH_MIN) {
      scored.push({ entity, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

function bestCandidates(
  queries: string[],
  snapshot: NonNullable<typeof cache>,
): Array<{ entity: SunbizEntityRecord; score: number }> {
  const byDoc = new Map<string, { entity: SunbizEntityRecord; score: number }>();
  for (const query of queries) {
    for (const hit of scoreCandidates(query, snapshot)) {
      const prev = byDoc.get(hit.entity.documentNumber);
      if (!prev || hit.score > prev.score) {
        byDoc.set(hit.entity.documentNumber, hit);
      }
    }
  }
  return [...byDoc.values()].sort((a, b) => b.score - a.score);
}

/**
 * Look up association standing by entity name against the local Sunbiz snapshot.
 */
export function lookupSunbizStanding(
  input: SunbizLookupInput,
): SunbizLookupResult {
  const retrievedAt = new Date().toISOString();
  const names = queryNames(input);
  const queryName = names[0] ?? null;

  const base = {
    source: SUNBIZ_SOURCE,
    sourceUrl: SUNBIZ_SOURCE_URL,
    retrievedAt,
    queryName,
  } as const;

  if (names.length === 0) {
    return {
      ...base,
      status: "unknown",
      match: null,
      matchScore: null,
      ambiguous: false,
      snapshotLoaded: false,
      snapshotAsOf: null,
    };
  }

  const snapshot = loadSnapshot(input.cwd);
  if (!snapshot.loaded) {
    return {
      ...base,
      status: "unknown",
      match: null,
      matchScore: null,
      ambiguous: false,
      snapshotLoaded: false,
      snapshotAsOf: snapshot.snapshotAsOf,
    };
  }

  const candidates = bestCandidates(names, snapshot);

  if (candidates.length === 0) {
    return {
      ...base,
      status: "not_found",
      match: null,
      matchScore: null,
      ambiguous: false,
      snapshotLoaded: true,
      snapshotAsOf: snapshot.snapshotAsOf,
    };
  }

  const best = candidates[0]!;
  const ambiguous = candidates.some(
    (c, i) =>
      i > 0 &&
      c.entity.documentNumber !== best.entity.documentNumber &&
      best.score - c.score <= AMBIGUOUS_NAME_DELTA,
  );

  if (ambiguous) {
    return {
      ...base,
      status: "unknown",
      match: null,
      matchScore: null,
      ambiguous: true,
      snapshotLoaded: true,
      snapshotAsOf: snapshot.snapshotAsOf,
    };
  }

  return {
    ...base,
    status: "found",
    match: best.entity,
    matchScore: best.score,
    ambiguous: false,
    snapshotLoaded: true,
    snapshotAsOf: snapshot.snapshotAsOf,
  };
}
