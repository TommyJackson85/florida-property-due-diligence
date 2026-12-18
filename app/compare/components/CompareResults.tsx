import Link from "next/link";
import {
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import {
  buildComparePrintHeadline,
  buildComparePrintProvenance,
  buildComparePrintSnapshots,
} from "@/lib/report/compare-print";
import {
  compareRulesVersionMismatchNote,
  shortenContentHash,
  type CompareRow,
  type CompareSideSummary,
} from "@/lib/report/compare-summary";
import { buildReportSharePath } from "@/lib/report/share-link";
import { CompareScrollTable } from "./CompareScrollTable";
import { CopyCompareIds } from "./CopyCompareIds";
import { CopyCompareLink } from "./CopyCompareLink";
import { DownloadCompareCsv } from "./DownloadCompareCsv";
import { PrintCompareButton } from "./PrintCompareButton";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

type CompareResultsProps = {
  left: CompareSideSummary;
  right: CompareSideSummary;
  rows: CompareRow[];
};

function SideHeader({ side }: { side: CompareSideSummary }) {
  const href = buildReportSharePath(side.address);
  return (
    <div>
      <p
        className={`text-lg font-semibold ${OUTCOME_CLASS[side.outcome]}`}
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        {OUTCOME_LABELS[side.outcome]}
      </p>
      <p className="mt-1 text-sm font-medium text-foreground">{side.address}</p>
      <p className="mt-1 font-mono text-xs text-muted">{side.reportId}</p>
      <p className="mt-0.5 text-xs text-muted">Rules {side.rulesVersion}</p>
      <p className="mt-0.5 font-mono text-xs text-muted">
        Hash {shortenContentHash(side.contentHash)}
      </p>
      <p className="mt-0.5 text-xs text-muted">
        Snapshots · {side.snapshotsLine}
      </p>
      {side.geocodeMatch.lines.length > 0 ? (
        <div
          className={`mt-2 space-y-0.5 text-xs ${
            side.geocodeMatch.differs ? "text-accent" : "text-muted"
          }`}
        >
          {side.geocodeMatch.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted">
          Geocode match unknown — confirm the pin before relying on overlays.
        </p>
      )}
      {side.lowConfidenceCount > 0 ? (
        <p className="mt-1 text-xs font-medium text-accent">
          {side.lowConfidenceCount} need
          {side.lowConfidenceCount === 1 ? "s" : ""} confirmation
        </p>
      ) : null}
      {side.attentionLabels.length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-medium uppercase tracking-wide text-accent">
            Needs attention
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-accent">
            {side.attentionLabels.slice(0, 5).map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
          {side.attentionLabels.length > 5 ? (
            <p className="mt-1 text-xs text-muted">
              +{side.attentionLabels.length - 5} more in the full report
            </p>
          ) : null}
        </div>
      ) : null}
      {side.freshnessAlerts.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-accent">
          {side.freshnessAlerts.map((alert) => (
            <li key={alert}>{alert}</li>
          ))}
        </ul>
      ) : null}
      {side.complianceNotes.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
          {side.complianceNotes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      {href ? (
        <p className="mt-1 text-sm print-hide">
          <Link
            href={href}
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            Open full report →
          </Link>
        </p>
      ) : null}
      {side.primaryReasons.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
          {side.primaryReasons.slice(0, 3).map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function CompareResults({ left, right, rows }: CompareResultsProps) {
  const rulesMismatch = compareRulesVersionMismatchNote(left, right);
  return (
    <div className="compare-print-root mt-8 space-y-6">
      <div className="mb-3 hidden print:block">
        <p className="text-sm font-medium tracking-wide text-accent">
          Florida condo screening
        </p>
        <p
          className="mt-1 text-base font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          {buildComparePrintHeadline(left, right)}
        </p>
        <p className="mt-1 text-xs text-muted">
          {buildComparePrintProvenance(left, right)}
        </p>
        <p className="mt-1 text-xs text-muted">
          {buildComparePrintSnapshots(left, right)}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Screening result based on public records for Florida addresses only.
          Informational only — not legal, financial, or insurance advice.
          Outcome labels are screening labels only, not underwriting or
          clearance. Not endorsed by FEMA, FDOR, DBPR, or the Florida Division
          of Corporations.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 print-hide">
        <p className="text-sm text-muted">
          Share re-runs both live lookups — addresses only, no notes or marks.
          CSV keeps both report IDs and content hashes for audit notes.
        </p>
        <div className="flex flex-wrap gap-2">
          <PrintCompareButton />
          <DownloadCompareCsv left={left} right={right} rows={rows} />
          <CopyCompareIds left={left} right={right} />
          <CopyCompareLink addressA={left.address} addressB={right.address} />
        </div>
      </div>

      {rulesMismatch ? (
        <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-medium text-accent">
          {rulesMismatch}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-md border border-border bg-panel p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Address A
          </p>
          <div className="mt-2">
            <SideHeader side={left} />
          </div>
        </div>
        <div className="rounded-md border border-border bg-panel p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Address B
          </p>
          <div className="mt-2">
            <SideHeader side={right} />
          </div>
        </div>
      </div>

      <CompareScrollTable rows={rows} />

      <p className="text-xs text-muted">
        Highlighted rows differ. Unknown / not found never count as safe — open
        each full report before deciding.
      </p>
    </div>
  );
}
