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
      /\b(A|AN|THE|CONDO|CONDOMINIUM|ASSN|ASSOC|ASOC|ASSOCIATION|INC|INCORPORATED|CO|COMPANY)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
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
  return tokenOverlapScore(ta, tb);
}
