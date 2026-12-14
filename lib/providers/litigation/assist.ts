/**
 * Litigation manual-assist provider.
 * Does not scrape court dockets (portals are often captcha / fee gated).
 * Builds county clerk + statewide search links from association name + county.
 */

import { normalizeCounty } from "@/lib/providers/dbpr/address";

export const LITIGATION_SOURCE = "Florida county clerk civil case search (manual)";
export const LITIGATION_FALLBACK_URL = "https://www.flcourts.gov/";

export type LitigationAssistLink = {
  label: string;
  url: string;
};

export type LitigationAssistResult = {
  status: "unknown";
  searchParty: string | null;
  countyKey: string | null;
  countyLabel: string | null;
  links: LitigationAssistLink[];
  guidance: string;
  source: typeof LITIGATION_SOURCE;
  sourceUrl: string;
  retrievedAt: string;
};

type CountyPortal = {
  /** Normalized key from normalizeCounty (e.g. DADE, BROWARD). */
  key: string;
  label: string;
  clerkSearchUrl: string;
  clerkLabel: string;
};

/**
 * Curated Florida clerk / civil-search landing pages for condo-heavy counties.
 * Prefer stable public landing pages over deep form URLs that rotate.
 */
export const FLORIDA_COUNTY_COURT_PORTALS: readonly CountyPortal[] = [
  {
    key: "DADE",
    label: "Miami-Dade",
    clerkSearchUrl: "https://www2.miamidadeclerk.gov/ocs/",
    clerkLabel: "Miami-Dade Clerk OCS (civil / family / probate)",
  },
  {
    key: "BROWARD",
    label: "Broward",
    clerkSearchUrl: "https://www.browardclerk.org/web2/CaseSearch/",
    clerkLabel: "Broward Clerk case search",
  },
  {
    key: "PALM BEACH",
    label: "Palm Beach",
    clerkSearchUrl: "https://www.mypalmbeachclerk.com/",
    clerkLabel: "Palm Beach Clerk (court records)",
  },
  {
    key: "HILLSBOROUGH",
    label: "Hillsborough",
    clerkSearchUrl: "https://hover.hillsclerk.com/html/case/caseSearch.html",
    clerkLabel: "Hillsborough Clerk case search",
  },
  {
    key: "ORANGE",
    label: "Orange",
    clerkSearchUrl: "https://myeclerk.myorangeclerk.com/",
    clerkLabel: "Orange Clerk myEClerk",
  },
  {
    key: "PINELLAS",
    label: "Pinellas",
    clerkSearchUrl: "https://courtrecords.mypinellasclerk.gov/search/case",
    clerkLabel: "Pinellas Clerk court records",
  },
  {
    key: "DUVAL",
    label: "Duval",
    clerkSearchUrl: "https://core.duvalclerk.com/",
    clerkLabel: "Duval Clerk CORE",
  },
  {
    key: "LEE",
    label: "Lee",
    clerkSearchUrl: "https://www.leeclerk.org/",
    clerkLabel: "Lee Clerk",
  },
  {
    key: "COLLIER",
    label: "Collier",
    clerkSearchUrl: "https://www.collierclerk.com/",
    clerkLabel: "Collier Clerk",
  },
  {
    key: "SARASOTA",
    label: "Sarasota",
    clerkSearchUrl: "https://www.sarasotaclerk.com/",
    clerkLabel: "Sarasota Clerk",
  },
  {
    key: "MANATEE",
    label: "Manatee",
    clerkSearchUrl: "https://www.manateeclerk.com/",
    clerkLabel: "Manatee Clerk",
  },
  {
    key: "VOLUSIA",
    label: "Volusia",
    clerkSearchUrl: "https://www.clerk.org/",
    clerkLabel: "Volusia Clerk",
  },
] as const;

const PORTAL_BY_KEY = new Map(
  FLORIDA_COUNTY_COURT_PORTALS.map((p) => [p.key, p]),
);

export function resolveCountyPortal(
  county: string | null | undefined,
): CountyPortal | null {
  const key = normalizeCounty(county);
  if (!key) return null;
  return PORTAL_BY_KEY.get(key) ?? null;
}

/** Prefer managing-entity legal name; fall back to condo project name. */
export function pickLitigationSearchParty(input: {
  managingEntityName?: string | null;
  condoName?: string | null;
  associationName?: string | null;
}): string | null {
  const candidates = [
    input.managingEntityName,
    input.associationName,
    input.condoName,
  ];
  for (const c of candidates) {
    const trimmed = c?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

/**
 * Build manual-assist litigation links. Always status unknown — never claims
 * “no cases found” without a docket query.
 */
export function buildLitigationAssist(input: {
  county?: string | null;
  managingEntityName?: string | null;
  condoName?: string | null;
  associationName?: string | null;
}): LitigationAssistResult {
  const retrievedAt = new Date().toISOString();
  const searchParty = pickLitigationSearchParty(input);
  const portal = resolveCountyPortal(input.county);
  const countyKey = normalizeCounty(input.county) || null;

  const links: LitigationAssistLink[] = [];
  if (portal) {
    links.push({
      label: portal.clerkLabel,
      url: portal.clerkSearchUrl,
    });
  }
  links.push({
    label: "Florida Courts (statewide directory)",
    url: LITIGATION_FALLBACK_URL,
  });
  links.push({
    label: "Civitek Florida OCRS (participating counties)",
    url: "https://www.civitekflorida.com/ocrs/app/search.xhtml",
  });

  const partyHint = searchParty
    ? `Search party name: “${searchParty}”`
    : "Search party name unavailable — use the association / managing entity legal name from DBPR or Sunbiz";

  const countyHint = portal
    ? `Start with the ${portal.label} County clerk civil search`
    : countyKey
      ? `County “${countyKey}” has no curated clerk link yet — use Florida Courts / Civitek OCRS`
      : "County unknown — confirm the circuit clerk for this parcel";

  const guidance = [
    "Not auto-queried (clerk portals are captcha / registration gated)",
    partyHint,
    countyHint,
    "Check civil cases as plaintiff and defendant; also ask the seller for pending claims / lawsuits disclosure",
  ].join(" — ");

  return {
    status: "unknown",
    searchParty,
    countyKey,
    countyLabel: portal?.label ?? null,
    links,
    guidance,
    source: LITIGATION_SOURCE,
    sourceUrl: portal?.clerkSearchUrl ?? LITIGATION_FALLBACK_URL,
    retrievedAt,
  };
}
