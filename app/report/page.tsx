import { headers } from "next/headers";
import Link from "next/link";
import { MAX_ADDRESS_LENGTH } from "@/lib/guardrails/address";
import {
  consumeRateLimit,
  RateLimitError,
} from "@/lib/guardrails/rate-limit";
import { buildParcelReport } from "@/lib/report/build-parcel-report";
import { buildSkeletonReport } from "@/lib/report/fixture";
import { groupFindingsByCategory } from "@/lib/rules/placeholders";
import {
  OUTCOME_LABELS,
  PRIMARY_FINDING_CATEGORIES,
  type Report,
  type ScreeningOutcome,
} from "@/lib/types/report";
import { CategorySection } from "./components/CategorySection";
import { EnvironmentalSection } from "./components/EnvironmentalSection";
import { ReportFooter } from "./components/ReportFooter";
import { ReportMap } from "./components/ReportMap";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

type ReportPageProps = {
  searchParams: Promise<{ address?: string }>;
};

function clientKeyFromHeaders(headerList: Headers): string {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return `ip:${first}`;
  }
  const realIp = headerList.get("x-real-ip")?.trim();
  if (realIp) return `ip:${realIp}`;
  return "ip:anonymous";
}

export default async function ReportPage({ searchParams }: ReportPageProps) {
  const params = await searchParams;
  const requestedAddress = params.address?.trim() ?? "";

  let report: Report = buildSkeletonReport();
  let lookupError: string | null = null;
  let warnings: string[] = [];

  if (requestedAddress) {
    try {
      const headerList = await headers();
      consumeRateLimit(clientKeyFromHeaders(headerList), {
        limit: 30,
        windowMs: 60_000,
      });

      const result = await buildParcelReport(requestedAddress);
      if (result.ok) {
        report = result.report;
        warnings = result.warnings;
      } else {
        lookupError = result.error;
        report = buildSkeletonReport(requestedAddress);
      }
    } catch (error) {
      if (error instanceof RateLimitError) {
        lookupError = error.message;
        report = buildSkeletonReport(requestedAddress);
      } else {
        lookupError =
          "Something went wrong while starting this screening lookup.";
        report = buildSkeletonReport(requestedAddress);
      }
    }
  }

  const grouped = groupFindingsByCategory(report.findings);
  const canExportPdf = Boolean(requestedAddress) && !lookupError;
  const pdfHref = canExportPdf
    ? `/api/report/pdf?address=${encodeURIComponent(requestedAddress)}`
    : null;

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
        Public-record findings score to continue / hold / pass, with a
        findings-based document checklist. Missing fields stay unknown or not
        found — never shown as safe. Florida addresses only.
      </p>
      <p className="mt-2 text-sm">
        <Link
          href="/"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          ← Property GIS check
        </Link>
      </p>

      <form method="get" className="mt-6 space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-foreground">
            Florida address
          </span>
          <input
            type="text"
            name="address"
            defaultValue={requestedAddress}
            placeholder="e.g. 100 SE 2nd St, Miami, FL"
            autoComplete="street-address"
            required
            maxLength={MAX_ADDRESS_LENGTH}
            className="w-full rounded-md border border-border bg-panel px-3.5 py-2.5 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-hover"
        >
          Run screening lookup
        </button>
      </form>

      {lookupError && (
        <div className="mt-4 rounded-md border border-danger/30 bg-panel px-4 py-3 text-sm text-danger">
          {lookupError}
        </div>
      )}

      {warnings.length > 0 && !lookupError && (
        <div className="mt-4 rounded-md border border-accent/30 bg-panel px-4 py-3 text-sm text-muted">
          <p className="font-medium text-foreground">
            Some sources were unavailable — those findings stay unknown (not
            treated as safe).
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Fail closed: guardrail / lookup errors must not show a scored Hold. */}
      {!lookupError && (
        <article className="mt-8 rounded-md border border-border bg-panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Address
              </p>
              <p className="mt-1 font-medium text-foreground">{report.address}</p>
            </div>
            {pdfHref ? (
              <a
                href={pdfHref}
                className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent"
              >
                Download PDF
              </a>
            ) : null}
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
              Screening only — Continue is not a clean bill of health. Continue /
              Hold / Pass is not legal, financial, or insurance advice.
            </p>
          </div>

          {report.location ? (
            <ReportMap
              location={report.location}
              floodZoneGeometry={report.floodZoneGeometry ?? null}
              parcelGeometry={report.parcelGeometry ?? null}
              evacZoneGeometry={report.evacZoneGeometry ?? null}
              wetlandGeometry={report.wetlandGeometry ?? null}
            />
          ) : null}

          <div className="mt-6 space-y-5">
            {PRIMARY_FINDING_CATEGORIES.map((category) => (
              <CategorySection
                key={category}
                category={category}
                findings={grouped[category]}
              />
            ))}
            <EnvironmentalSection findings={grouped.environmental} />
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
                Run a screening lookup to generate document requests from
                findings. Items are derived only from evidence gaps — never shown
                as cleared.
              </p>
            ) : (
              <>
                <p className="mt-2 text-xs text-muted">
                  {report.checklist.length} request
                  {report.checklist.length === 1 ? "" : "s"} derived from
                  findings — not a clearance list.
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-foreground">
                  {report.checklist.map((item) => (
                    <li key={item.id}>
                      {item.label}
                      {item.reason ? (
                        <span className="text-muted"> — {item.reason}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <ReportFooter />
        </article>
      )}
    </div>
  );
}
