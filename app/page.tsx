import Link from "next/link";
import { ScreeningDisclaimerAck } from "./components/ScreeningDisclaimerAck";
import { ScreeningLookupShell } from "./report/components/ScreeningLookupShell";

/**
 * Product home: condo screening is primary; full GIS layers live on `/gis`.
 */
export default function Home() {
  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida condo screening
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Florida Property Due Diligence
      </h1>
      <p className="mt-3 max-w-lg text-base text-muted">
        Screen a Florida condo address for public-record findings, a screening
        outcome label, and a document-request checklist. Missing data stays
        unknown or not found — never treated as safe.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link
          href="/compare"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          Compare two addresses
        </Link>
        <Link
          href="/gis"
          className="font-medium text-accent underline-offset-2 hover:underline"
        >
          Property GIS layers →
        </Link>
        <Link
          href="/terms"
          className="font-medium text-muted underline-offset-2 hover:underline hover:text-accent"
        >
          Draft terms
        </Link>
        <Link
          href="/compliance"
          className="font-medium text-muted underline-offset-2 hover:underline hover:text-accent"
        >
          Compliance inventory
        </Link>
      </p>

      <ScreeningDisclaimerAck>
        <ScreeningLookupShell defaultAddress="" recentRecord={null}>
          <p className="mt-6 text-sm text-muted">
            Run a lookup to open the full screening report. Recent lookups and
            saved screenings on this device appear with the address form.
          </p>
        </ScreeningLookupShell>
      </ScreeningDisclaimerAck>
    </div>
  );
}
