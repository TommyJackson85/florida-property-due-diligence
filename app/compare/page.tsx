import Link from "next/link";
import { headers } from "next/headers";
import { clientKeyFromHeaders } from "@/lib/guardrails/client-key";
import {
  consumeRateLimit,
  RateLimitError,
} from "@/lib/guardrails/rate-limit";
import { buildParcelReport } from "@/lib/report/build-parcel-report";
import {
  buildCompareRows,
  buildCompareSideSummary,
} from "@/lib/report/compare-summary";
import { ScreeningDisclaimerAck } from "@/app/components/ScreeningDisclaimerAck";
import { requestHasAcceptedTerms, TERMS_REQUIRED_ERROR } from "@/lib/terms/gate";
import { ReportFooter } from "@/app/report/components/ReportFooter";
import { CompareLookupShell } from "./components/CompareLookupShell";
import { CompareResults } from "./components/CompareResults";

type ComparePageProps = {
  searchParams: Promise<{ a?: string; b?: string }>;
};

type SideResult =
  | { ok: true; summary: ReturnType<typeof buildCompareSideSummary> }
  | { ok: false; address: string; error: string };

async function loadSide(address: string): Promise<SideResult> {
  const result = await buildParcelReport(address);
  if (result.ok) {
    return { ok: true, summary: buildCompareSideSummary(result.report) };
  }
  return { ok: false, address, error: result.error };
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const params = await searchParams;
  const addressA = params.a?.trim() ?? "";
  const addressB = params.b?.trim() ?? "";
  const ready = Boolean(addressA && addressB);

  let left: SideResult | null = null;
  let right: SideResult | null = null;
  let gateError: string | null = null;

  if (ready && !(await requestHasAcceptedTerms())) {
    gateError = TERMS_REQUIRED_ERROR;
  } else if (ready) {
    try {
      const headerList = await headers();
      // Two lookups — count both against the same IP budget.
      consumeRateLimit(clientKeyFromHeaders(headerList), {
        limit: 30,
        windowMs: 60_000,
      });
      consumeRateLimit(clientKeyFromHeaders(headerList), {
        limit: 30,
        windowMs: 60_000,
      });

      const [aResult, bResult] = await Promise.all([
        loadSide(addressA),
        loadSide(addressB),
      ]);
      left = aResult;
      right = bResult;
    } catch (error) {
      if (error instanceof RateLimitError) {
        gateError = error.message;
      } else {
        gateError = "Something went wrong while comparing these addresses.";
      }
    }
  }

  const rows =
    left && right && left.ok && right.ok
      ? buildCompareRows(left.summary, right.summary)
      : [];

  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida condo screening
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Compare screenings
      </h1>
      <p className="mt-3 max-w-lg text-base text-muted">
        Run two Florida addresses side by side. Differences are highlighted;
        unknown and not found never count as safe.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm print-hide">
        <Link
          href="/"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          ← Home
        </Link>
        <Link
          href="/report"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          Single report
        </Link>
        <Link
          href="/compliance"
          className="font-medium text-muted underline-offset-2 hover:underline hover:text-accent"
        >
          Compliance inventory
        </Link>
      </p>

      <ScreeningDisclaimerAck>
        <CompareLookupShell defaultA={addressA} defaultB={addressB}>
          {gateError ? (
            <div className="mt-4 rounded-md border border-danger/30 bg-panel px-4 py-3 text-sm text-danger">
              {gateError}
            </div>
          ) : null}

          {ready && !gateError && left && right ? (
            left.ok && right.ok ? (
              <>
                <CompareResults
                  left={left.summary}
                  right={right.summary}
                  rows={rows}
                />
                <ReportFooter
                  notices={[
                    ...new Set([
                      ...(left.summary.attributionNotices ?? []),
                      ...(right.summary.attributionNotices ?? []),
                    ]),
                  ]}
                />
              </>
            ) : (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <SideError side="A" result={left} />
                <SideError side="B" result={right} />
              </div>
            )
          ) : null}
        </CompareLookupShell>
      </ScreeningDisclaimerAck>
    </div>
  );
}

function SideError({
  side,
  result,
}: {
  side: "A" | "B";
  result: SideResult;
}) {
  if (result.ok) {
    return (
      <div className="rounded-md border border-border bg-panel px-4 py-3 text-sm text-muted">
        Address {side} loaded ({result.summary.outcomeLabel}).
      </div>
    );
  }
  return (
    <div className="rounded-md border border-danger/30 bg-panel px-4 py-3 text-sm text-danger">
      <p className="font-medium text-foreground">Address {side}</p>
      <p className="mt-1">{result.address}</p>
      <p className="mt-2">{result.error}</p>
    </div>
  );
}
