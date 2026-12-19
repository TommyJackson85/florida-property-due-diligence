import { headers } from "next/headers";
import Link from "next/link";
import { clientKeyFromHeaders } from "@/lib/guardrails/client-key";
import {
  consumeRateLimit,
  RateLimitError,
} from "@/lib/guardrails/rate-limit";
import { buildParcelReport } from "@/lib/report/build-parcel-report";
import { buildSkeletonReport } from "@/lib/report/fixture";
import { attributionNoticesForReport } from "@/lib/report/attribution";
import { buildScanSummary } from "@/lib/report/scan-summary";
import { groupFindingsByCategory } from "@/lib/rules/placeholders";
import {
  PRIMARY_FINDING_CATEGORIES,
  type Report,
} from "@/lib/types/report";
import { ScreeningDisclaimerAck } from "@/app/components/ScreeningDisclaimerAck";
import { requestHasAcceptedTerms, TERMS_REQUIRED_ERROR } from "@/lib/terms/gate";
import { AttentionSection } from "./components/AttentionSection";
import { CategorySection } from "./components/CategorySection";
import { ChecklistSection } from "./components/ChecklistSection";
import { CopyReportLink } from "./components/CopyReportLink";
import { EnvironmentalSection } from "./components/EnvironmentalSection";
import { OutcomeSummary } from "./components/OutcomeSummary";
import { PrintReportButton } from "./components/PrintReportButton";
import { GeocodeMatchNote } from "./components/GeocodeMatchNote";
import { ReportAuditTrail } from "./components/ReportAuditTrail";
import { ReportFooter } from "./components/ReportFooter";
import { ReportMap } from "./components/ReportMap";
import { ReportViewTabs } from "./components/ReportViewTabs";
import { ScreeningLookupShell } from "./components/ScreeningLookupShell";
import { ScreeningNotes } from "./components/ScreeningNotes";
import { WhyOutcomeSection } from "./components/WhyOutcomeSection";

type ReportPageProps = {
  searchParams: Promise<{ address?: string }>;
};

export default async function ReportPage({ searchParams }: ReportPageProps) {
  const params = await searchParams;
  const requestedAddress = params.address?.trim() ?? "";

  let report: Report = buildSkeletonReport();
  let lookupError: string | null = null;
  let warnings: string[] = [];

  if (requestedAddress && !(await requestHasAcceptedTerms())) {
    lookupError = TERMS_REQUIRED_ERROR;
  } else if (requestedAddress) {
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
  const scan = buildScanSummary(report);
  const canExportPdf = Boolean(requestedAddress) && !lookupError;
  const pdfHref = canExportPdf
    ? `/api/report/pdf?address=${encodeURIComponent(requestedAddress)}`
    : null;

  return (
    <div className="animate-fade-up">
      <div className="print-hide">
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
          Public-record findings score to a screening outcome label, with a
          findings-based document checklist. Missing fields stay unknown or not
          found — never shown as safe. Florida addresses only.
        </p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link
            href="/"
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            ← Home
          </Link>
          <Link
            href="/compare"
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            Compare
          </Link>
          <Link
            href="/gis"
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            Property GIS check
          </Link>
          <Link
            href="/compliance"
            className="font-medium text-muted underline-offset-2 hover:underline hover:text-accent"
          >
            Compliance inventory
          </Link>
        </p>
      </div>

      <ScreeningDisclaimerAck>
      <ScreeningLookupShell
        defaultAddress={requestedAddress}
        recentRecord={
          requestedAddress && !lookupError
            ? { address: report.address, outcome: report.outcome }
            : null
        }
      >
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
          <article className="report-print-root mt-8 rounded-md border border-border bg-panel p-5 print:mt-0">
            <p className="mb-3 hidden text-sm font-medium tracking-wide text-accent print:block">
              Florida condo screening report
            </p>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">
                  Address
                </p>
                <p className="mt-1 font-medium text-foreground">
                  {report.address}
                </p>
                <GeocodeMatchNote geocode={report.geocode} />
              </div>
              <div className="flex flex-wrap gap-2 print-hide">
                {requestedAddress ? (
                  <CopyReportLink address={report.address} />
                ) : null}
                {pdfHref ? (
                  <>
                    <a
                      href={pdfHref}
                      className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent"
                    >
                      Download PDF
                    </a>
                    <PrintReportButton />
                  </>
                ) : null}
              </div>
            </div>

            <ReportViewTabs
              report={report}
              reportView={
                <>
                  <OutcomeSummary summary={scan} />
                  <WhyOutcomeSection triggers={report.whyOutcome} />
                  <ReportAuditTrail report={report} />
                  <AttentionSection findings={scan.attention} />
                  <ChecklistSection
                    checklist={report.checklist}
                    address={report.address}
                  />
                  <div className="print-hide">
                    <ScreeningNotes address={report.address} />
                  </div>

                  {report.location ? (
                    <div className="print-hide">
                      <ReportMap
                        location={report.location}
                        floodZoneGeometry={report.floodZoneGeometry ?? null}
                        parcelGeometry={report.parcelGeometry ?? null}
                        evacZoneGeometry={report.evacZoneGeometry ?? null}
                        wetlandGeometry={report.wetlandGeometry ?? null}
                      />
                    </div>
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

                  <ReportFooter notices={attributionNoticesForReport(report)} />
                </>
              }
            />
          </article>
        )}
      </ScreeningLookupShell>
      </ScreeningDisclaimerAck>
    </div>
  );
}
