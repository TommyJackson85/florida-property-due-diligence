/**
 * Document-request manual assist for financial / insurance findings that are
 * not available from public GIS or registry scrapes. Always unknown — never
 * invents assessments, dues, or a master policy from silence.
 */

export const DOCUMENT_ASSIST_SOURCE =
  "Association / seller document request (manual)";
export const DOCUMENT_ASSIST_SOURCE_URL =
  "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/";
export const FLORIDA_CONDO_STATUTES_URL =
  "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0700-0799/0718/0718.html";

export type DocumentAssistLink = {
  label: string;
  url: string;
};

export type DocumentAssistTopic =
  | "special_assessment"
  | "association_dues"
  | "master_insurance";

export type DocumentAssistItem = {
  key: DocumentAssistTopic;
  label: string;
  guidance: string;
  links: DocumentAssistLink[];
};

export type DocumentAssistResult = {
  status: "unknown";
  associationHint: string | null;
  items: DocumentAssistItem[];
  source: typeof DOCUMENT_ASSIST_SOURCE;
  sourceUrl: typeof DOCUMENT_ASSIST_SOURCE_URL;
  retrievedAt: string;
};

const SHARED_LINKS: readonly DocumentAssistLink[] = [
  {
    label: "DBPR condominium public records",
    url: DOCUMENT_ASSIST_SOURCE_URL,
  },
  {
    label: "Florida Condominium Act (Ch. 718)",
    url: FLORIDA_CONDO_STATUTES_URL,
  },
];

function pickAssociationHint(input: {
  managingEntityName?: string | null;
  condoName?: string | null;
}): string | null {
  for (const candidate of [input.managingEntityName, input.condoName]) {
    const trimmed = candidate?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

/**
 * Build manual document-request guidance for assessments, dues, and master
 * insurance. Public sources do not publish reliable unit-level amounts.
 */
export function buildDocumentAssist(input: {
  managingEntityName?: string | null;
  condoName?: string | null;
}): DocumentAssistResult {
  const retrievedAt = new Date().toISOString();
  const associationHint = pickAssociationHint(input);
  const party = associationHint
    ? `Request from “${associationHint}” (or the seller / closing agent)`
    : "Request from the association managing entity, seller, or closing agent";

  const items: DocumentAssistItem[] = [
    {
      key: "special_assessment",
      label: "Special assessments",
      guidance: [
        "Not in a public statewide feed",
        party,
        "Ask for special assessment history (last 5 years) and any pending or noticed assessments",
      ].join(" — "),
      links: [...SHARED_LINKS],
    },
    {
      key: "association_dues",
      label: "Current association dues",
      guidance: [
        "Not in a public statewide feed",
        party,
        "Ask for the current operating budget, reserve schedule, and unit dues / ledger",
      ].join(" — "),
      links: [...SHARED_LINKS],
    },
    {
      key: "master_insurance",
      label: "Master insurance policy",
      guidance: [
        "Master policy pages are not auto-fetched",
        party,
        "Ask for the declarations page, certificate of insurance, and latest renewal / premium notice",
      ].join(" — "),
      links: [...SHARED_LINKS],
    },
  ];

  return {
    status: "unknown",
    associationHint,
    items,
    source: DOCUMENT_ASSIST_SOURCE,
    sourceUrl: DOCUMENT_ASSIST_SOURCE_URL,
    retrievedAt,
  };
}
