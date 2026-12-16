/**
 * Address / name normalization for DBPR condo registry and SIRS matching.
 */

const STREET_ALIASES: Record<string, string> = {
  STREET: "ST",
  STR: "ST",
  AVENUE: "AVE",
  AV: "AVE",
  BOULEVARD: "BLVD",
  DRIVE: "DR",
  ROAD: "RD",
  LANE: "LN",
  COURT: "CT",
  PLACE: "PL",
  TERRACE: "TER",
  TERR: "TER",
  CIRCLE: "CIR",
  HIGHWAY: "HWY",
  PARKWAY: "PKWY",
  EXPRESSWAY: "EXPY",
  FREEWAY: "FWY",
  NORTH: "N",
  SOUTH: "S",
  EAST: "E",
  WEST: "W",
  NORTHEAST: "NE",
  NORTHWEST: "NW",
  SOUTHEAST: "SE",
  SOUTHWEST: "SW",
};

/** DBPR uses "Dade"; DOR / Census often use "Miami-Dade". */
const COUNTY_ALIASES: Record<string, string> = {
  "MIAMI DADE": "DADE",
  "MIAMI-DADE": "DADE",
  "ST JOHNS": "ST. JOHNS",
  "SAINT JOHNS": "ST. JOHNS",
  "ST LUCIE": "ST. LUCIE",
  "SAINT LUCIE": "ST. LUCIE",
};

export function normalizeCounty(county: string | null | undefined): string {
  if (!county) return "";
  const compact = county
    .toUpperCase()
    .replace(/COUNTY$/i, "")
    .replace(/[^A-Z0-9.]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return COUNTY_ALIASES[compact] ?? compact;
}

export function normalizeToken(token: string): string {
  const upper = token.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return STREET_ALIASES[upper] ?? upper;
}

const DIRECTIONALS = new Set([
  "N",
  "S",
  "E",
  "W",
  "NE",
  "NW",
  "SE",
  "SW",
]);

const STREET_TYPES = new Set([
  "ST",
  "AVE",
  "RD",
  "DR",
  "BLVD",
  "LN",
  "CT",
  "PL",
  "TER",
  "CIR",
  "HWY",
  "PKWY",
  "EXPY",
  "FWY",
]);

/**
 * Tokens through the street type only (drop trailing city/state leftovers).
 * "100 SE 2ND ST MIAMI" → ["SE","2ND","ST"] so city cannot inflate overlap.
 */
export function streetCoreTokens(tokens: string[]): string[] {
  const typeIdx = tokens.findIndex((t) => STREET_TYPES.has(t));
  if (typeIdx < 0) {
    return tokens.filter((t) => !DIRECTIONALS.has(t));
  }
  return tokens.slice(0, typeIdx + 1);
}

function directionalTokens(tokens: string[]): string[] {
  return tokens.filter((t) => DIRECTIONALS.has(t));
}

function streetNameTokens(core: string[]): string[] {
  return core.filter((t) => !DIRECTIONALS.has(t) && !STREET_TYPES.has(t));
}

/**
 * Hard gates beyond raw token overlap: directionals must agree when both
 * sides have one, and at least one street-name token must overlap.
 */
export function streetsCompatible(
  queryTokens: string[],
  candidateTokens: string[],
): boolean {
  const qCore = streetCoreTokens(queryTokens);
  const cCore = streetCoreTokens(candidateTokens);

  const qDir = directionalTokens(qCore);
  const cDir = directionalTokens(cCore);
  if (qDir.length > 0 && cDir.length > 0) {
    const cSet = new Set(cDir);
    if (!qDir.some((d) => cSet.has(d))) return false;
  }

  const qName = streetNameTokens(qCore);
  const cName = streetNameTokens(cCore);
  if (qName.length > 0 && cName.length > 0) {
    const cSet = new Set(cName);
    if (!qName.some((n) => cSet.has(n))) return false;
  }

  return true;
}

/** Strip unit / condo designators that differ across sources. */
export function stripUnitSuffix(text: string): string {
  return text
    .replace(
      /\b(?:APT|APARTMENT|UNIT|STE|SUITE|#)\s*[A-Z0-9-]+\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAddressLine(raw: string): {
  houseNumber: string | null;
  tokens: string[];
  normalized: string;
} {
  const cleaned = stripUnitSuffix(
    raw
      .toUpperCase()
      .replace(/[.,#]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
  const parts = cleaned.split(" ").filter(Boolean);
  let houseNumber: string | null = null;
  const rest: string[] = [];
  for (const part of parts) {
    if (houseNumber == null && /^\d+[A-Z]?$/.test(part)) {
      houseNumber = part.replace(/[A-Z]$/, "");
      continue;
    }
    // Skip state/zip-ish tokens later in the string.
    if (/^(FL|FLORIDA)$/.test(part)) continue;
    if (/^\d{5}(-\d{4})?$/.test(part)) continue;
    rest.push(normalizeToken(part));
  }
  const tokens = rest.filter(Boolean);
  return {
    houseNumber,
    tokens,
    normalized: [houseNumber, ...tokens].filter(Boolean).join(" "),
  };
}

export function normalizeName(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(
      /\b(A|AN|THE|CONDO|CONDOS|CONDOMINIUM|ASSN|ASSOC|ASOC|ASN|ASSOCIATION|INC|INCORPORATED|CO|COMPANY)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Collapse Saint/St./ST variants for city matching. */
export function normalizeCityName(city: string | null | undefined): string {
  if (!city) return "";
  return city
    .toUpperCase()
    .replace(/\bSAINT\b/g, "ST")
    .replace(/\bST\./g, "ST")
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Phase / building-number tokens (roman or arabic) that distinguish
 * "Long Bayou VI" from "Long Bayou IV".
 */
const PHASE_TOKEN_RE = /^(?:[0-9]{1,4}|[IVX]{1,6})$/;

export function phaseTokens(tokens: string[]): string[] {
  return tokens.filter((t) => PHASE_TOKEN_RE.test(t));
}

/**
 * When the query names a phase (VI, 4, …), the candidate must share it.
 * Queries without a phase stay compatible with any candidate.
 */
export function phasesCompatible(
  queryTokens: string[],
  candidateTokens: string[],
): boolean {
  const required = phaseTokens(queryTokens);
  if (required.length === 0) return true;
  const available = new Set(phaseTokens(candidateTokens));
  return required.every((p) => available.has(p));
}

export function tokenOverlapScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let hit = 0;
  for (const t of a) {
    if (setB.has(t)) hit += 1;
  }
  return hit / Math.max(a.length, b.length);
}

export function nameSimilarity(a: string, b: string): number {
  const ta = normalizeName(a).split(" ").filter(Boolean);
  const tb = normalizeName(b).split(" ").filter(Boolean);
  if (!phasesCompatible(ta, tb)) return 0;
  return tokenOverlapScore(ta, tb);
}
