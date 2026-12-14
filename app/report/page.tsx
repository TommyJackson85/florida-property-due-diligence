import Link from "next/link";
import { buildSkeletonReport } from "@/lib/report/fixture";
import { groupFindingsByCategory } from "@/lib/rules/placeholders";
import {
  FINDING_CATEGORIES,
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import { CategorySection } from "./components/CategorySection";
import { ReportFooter } from "./components/ReportFooter";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

export default function ReportPage() {
  const report = buildSkeletonReport();
  const grouped = groupFindingsByCategory(report.findings);

  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida condo screening
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Screening report
      </h1>
      <p className="mt-3 max-w-lg text-base text-muted">
        Skeleton report layout. Findings use found / not_found / unknown only —
        missing data is never shown as safe. Provider lookups and scoring land
        in later PRs.
      </p>
      <p className="mt-2 text-sm">
        <Link
          href="/"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          ← Property GIS check
        </Link>
      </p>

      <article className="mt-8 rounded-md border border-border bg-panel p-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Address
          </p>
          <p className="mt-1 font-medium text-foreground">{report.address}</p>
        </div>

        <div className="mt-5 rounded-md border border-border/80 bg-background/40 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Screening outcome
          </p>
          <p
            className={`mt-1 text-xl font-semibold ${OUTCOME_CLASS[report.outcome]}`}
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            {OUTCOME_LABELS[report.outcome]}
          </p>
          {report.outcomeReasons.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              {report.outcomeReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">
            Screening only, not a clean bill of health.
          </p>
        </div>

        <div className="mt-6 space-y-5">
          {FINDING_CATEGORIES.map((category) => (
            <CategorySection
              key={category}
              category={category}
              findings={grouped[category]}
            />
          ))}
        </div>

        <section className="mt-6 border-t border-border pt-4">
          <h3
            className="text-sm font-semibold text-foreground"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            Document-request checklist
          </h3>
          {report.checklist.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              Checklist generator lands in a later PR. Items will be derived
              from findings only — no invented clearances.
            </p>
          ) : (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground">
              {report.checklist.map((item) => (
                <li key={item.id}>
                  {item.label}
                  {item.reason ? (
                    <span className="text-muted"> — {item.reason}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <ReportFooter />
      </article>
    </div>
  );
}
