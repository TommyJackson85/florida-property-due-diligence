/**
 * Remaining compliance / product decisions after the legal-risk hardening stack.
 * Technical checklist only — not legal advice. Do not invent licence conclusions here.
 */

export type OpenItemStatus =
  | "needs_counsel"
  | "do_not_merge"
  | "product_decision";

export type ComplianceOpenItem = {
  id: string;
  status: OpenItemStatus;
  title: string;
  detail: string;
  /** Related GitHub PR number when applicable. */
  pr?: number;
  /** Source-register / code anchors. */
  refs: string[];
};

/**
 * Items still blocked on counsel or an explicit product decision.
 * Remove or retarget when counsel clears / the PR is closed by the owner.
 */
export const COMPLIANCE_OPEN_ITEMS: readonly ComplianceOpenItem[] = [
  {
    id: "snapshot-commercial-redistribution",
    status: "needs_counsel",
    title: "DBPR / Sunbiz snapshot commercial redistribution",
    detail:
      "Local DBPR / Sunbiz extracts remain commercialUse=unknown. Raw files are gitignored and not publicly served; earlier public git history still contains copies. data/NOTICE.md states redistribution is not cleared. Counsel must verify terms before charging customers or re-hosting raw files.",
    refs: [
      "data/NOTICE.md",
      "lib/compliance/source-register.ts",
      "lib/compliance/snapshot-redistribution.ts",
    ],
  },
  {
    id: "source-terms-urls",
    status: "needs_counsel",
    title: "Counsel review of recorded source terms",
    detail:
      "Some SOURCE_REGISTER rows now record termsUrl, termsNotes, reviewedOn, and reviewedBy (AI summary, pending counsel). Remaining unread sources stay termsUrl=null with termsNotes \"Not yet reviewed\". commercialUse stays unknown until counsel verifies — recording a URL is not clearance.",
    refs: ["lib/compliance/source-register.ts"],
  },
  {
    id: "dbpr-cloudflare-browser-ua-spoof",
    status: "do_not_merge",
    title: "DBPR Cloudflare browser-UA spoof refresh PR",
    detail:
      "PR #98 refreshes condo CSVs using browser-like User-Agent / Referer to bypass Cloudflare. Rejected approach — prefer manual browser download + identifying product UA only. Leave the PR open until the owner closes it; do not merge.",
    pr: 98,
    refs: [
      "scripts/refresh-dbpr-condo-snapshots.mjs",
      "lib/http/user-agent.ts",
      "README.md",
    ],
  },
  {
    id: "draft-product-terms",
    status: "needs_counsel",
    title: "Draft product terms pending counsel review",
    detail:
      "/terms is a draft headed DRAFT: pending counsel review. Bracketed placeholders remain for company name, address, venue, contact, privacy summary, effective date, and data handling. Server acceptance records a session id, terms version, timestamp, and IP hash when TERMS_ACCEPTANCE_PEPPER is set. This is not legal advice.",
    refs: ["app/terms/page.tsx", "lib/terms/document.ts", "lib/terms/acceptance.ts"],
  },
  {
    id: "compare-snapshots-metric-pr-97",
    status: "product_decision",
    title: "Close superseded compare Snapshots PR #97",
    detail:
      "PR #97 (compare snapshots dates metric) is superseded by merged #117. Owner may close #97; do not merge the stale branch.",
    pr: 97,
    refs: [
      "lib/report/compare-summary.ts",
      "app/compare/components/CompareResults.tsx",
    ],
  },
] as const;

export function complianceOpenItemsByStatus(
  status: OpenItemStatus,
): ComplianceOpenItem[] {
  return COMPLIANCE_OPEN_ITEMS.filter((item) => item.status === status);
}

/** Items that still need attorney review before commercial claims. */
export function complianceItemsNeedingCounsel(): ComplianceOpenItem[] {
  return complianceOpenItemsByStatus("needs_counsel");
}
