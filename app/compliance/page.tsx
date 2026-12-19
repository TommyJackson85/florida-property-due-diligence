import Link from "next/link";
import { RUNTIME_DEPENDENCY_LICENCES } from "@/lib/compliance/dependency-licences";
import { COMPLIANCE_OPEN_ITEMS } from "@/lib/compliance/open-items";
import {
  SOURCE_REGISTER,
  sourceRegisterPriorityReview,
  sourceTermsUrls,
  type SourceRegisterEntry,
} from "@/lib/compliance/source-register";
import {
  TERMS_DRAFT_HEADING,
  TERMS_PATH,
  TERMS_VERSION,
} from "@/lib/terms/document";

function TermsUrls({ entry }: { entry: SourceRegisterEntry }) {
  const urls = sourceTermsUrls(entry);
  if (urls.length === 0) {
    return <span>none recorded</span>;
  }
  return (
    <>
      {urls.map((url, index) => (
        <span key={url}>
          {index > 0 ? " · " : null}
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline-offset-2 hover:underline"
          >
            {url}
          </a>
        </span>
      ))}
    </>
  );
}

export const metadata = {
  title: "Compliance inventory — Florida Property Due Diligence",
  description:
    "Technical inventory of upstream sources, open counsel items, and runtime dependency licences. Not legal advice.",
};

/**
 * Operator / counsel handoff page — inventories only, not clearance.
 */
export default function CompliancePage() {
  const priority = sourceRegisterPriorityReview();
  const counsel = COMPLIANCE_OPEN_ITEMS.filter((i) => i.status === "needs_counsel");
  const doNotMerge = COMPLIANCE_OPEN_ITEMS.filter(
    (i) => i.status === "do_not_merge",
  );
  const productDecisions = COMPLIANCE_OPEN_ITEMS.filter(
    (i) => i.status === "product_decision",
  );

  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm">
        <Link
          href="/"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          ← Condo screening
        </Link>
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Compliance inventory
      </h1>
      <p className="mt-3 max-w-xl text-base text-muted">
        Technical handoff for operators and counsel. This page is{" "}
        <strong className="font-medium text-foreground">not legal advice</strong>{" "}
        and does not clear commercial redistribution or source terms.
      </p>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-foreground">Draft terms</h2>
        <p className="mt-2 text-sm text-muted">
          {TERMS_DRAFT_HEADING}. Current version{" "}
          <code className="text-foreground">{TERMS_VERSION}</code>.{" "}
          <Link
            href={TERMS_PATH}
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            Open /terms
          </Link>
          . Screening stays blocked until this version is accepted on the server.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-foreground">Open items</h2>
        <p className="mt-1 text-sm text-muted">
          From <code className="text-foreground">lib/compliance/open-items.ts</code>.
        </p>
        {doNotMerge.length > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-medium uppercase tracking-wide text-accent">
              Do not merge
            </h3>
            <ul className="mt-2 space-y-3 text-sm text-foreground">
              {doNotMerge.map((item) => (
                <li key={item.id}>
                  <p className="font-medium">
                    {item.title}
                    {item.pr != null ? ` (PR #${item.pr})` : ""}
                  </p>
                  <p className="mt-0.5 text-muted">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {counsel.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-sm font-medium uppercase tracking-wide text-muted">
              Needs counsel
            </h3>
            <ul className="mt-2 space-y-3 text-sm text-foreground">
              {counsel.map((item) => (
                <li key={item.id}>
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-0.5 text-muted">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {productDecisions.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-sm font-medium uppercase tracking-wide text-muted">
              Product decisions
            </h3>
            <ul className="mt-2 space-y-3 text-sm text-foreground">
              {productDecisions.map((item) => (
                <li key={item.id}>
                  <p className="font-medium">
                    {item.title}
                    {item.pr != null ? ` (PR #${item.pr})` : ""}
                  </p>
                  <p className="mt-0.5 text-muted">{item.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-foreground">
          Priority source review
        </h2>
        <p className="mt-1 text-sm text-muted">
          Register rows with red risk, raw snapshots in-repo, or missing terms
          URL ({priority.length} of {SOURCE_REGISTER.length}).
        </p>
        <ul className="mt-4 space-y-4 text-sm">
          {priority.map((entry) => (
            <li key={entry.id} className="border-t border-border/60 pt-3">
              <p className="font-medium text-foreground">
                {entry.name}{" "}
                <span className="font-normal text-muted">
                  [{entry.risk} · {entry.redistribution} · commercialUse=
                  {entry.commercialUse}]
                </span>
              </p>
              <p className="mt-0.5 break-all text-muted">
                <a
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline-offset-2 hover:underline"
                >
                  {entry.url}
                </a>
              </p>
              <p className="mt-1 text-muted">{entry.notes}</p>
              <p className="mt-1 text-muted">
                Terms: <TermsUrls entry={entry} />
              </p>
              <p className="mt-1 text-muted">{entry.termsNotes}</p>
              <p className="mt-1 text-muted">
                Reviewed {entry.reviewedOn} · {entry.reviewedBy}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-foreground">
          Full source register
        </h2>
        <p className="mt-1 text-sm text-muted">
          Every recorded source, including terms notes. commercialUse stays
          unknown until counsel verifies — this is not clearance.
        </p>
        <ul className="mt-4 space-y-4 text-sm">
          {SOURCE_REGISTER.map((entry) => (
            <li key={entry.id} className="border-t border-border/60 pt-3">
              <p className="font-medium text-foreground">
                {entry.name}{" "}
                <span className="font-normal text-muted">
                  [{entry.risk} · {entry.redistribution} · commercialUse=
                  {entry.commercialUse}]
                </span>
              </p>
              <p className="mt-0.5 break-all text-muted">
                Terms: <TermsUrls entry={entry} />
              </p>
              <p className="mt-1 text-muted">{entry.termsNotes}</p>
              <p className="mt-1 text-muted">
                Reviewed {entry.reviewedOn} · {entry.reviewedBy}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-foreground">
          Runtime dependency licences
        </h2>
        <p className="mt-1 text-sm text-muted">
          Declared SPDX from package.json — see{" "}
          <code className="text-foreground">
            lib/compliance/dependency-licences.ts
          </code>
          .
        </p>
        <ul className="mt-4 space-y-2 text-sm text-foreground">
          {RUNTIME_DEPENDENCY_LICENCES.map((dep) => (
            <li key={dep.name}>
              <span className="font-medium">{dep.name}</span>
              <span className="text-muted">
                {" "}
                · {dep.spdx} · {dep.purpose}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-10 text-sm text-muted">
        Also see <code className="text-foreground">data/NOTICE.md</code> for
        local snapshot extracts, which are not committed or publicly served.
        Machine-readable copy:{" "}
        <Link
          href="/api/compliance"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          /api/compliance
        </Link>
        .
      </p>
    </div>
  );
}
