import {
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import {
  shortenOutcomeReason,
  type ScanSummary,
} from "@/lib/report/scan-summary";

const OUTCOME_CLASS: Record<ScreeningOutcome, string> = {
  continue: "text-ok",
  hold: "text-accent",
  pass: "text-danger",
};

type OutcomeSummaryProps = {
  summary: ScanSummary;
};

function countLine(summary: ScanSummary): string {
  const parts: string[] = [];
  if (summary.redFlagCount > 0) {
    parts.push(
      `${summary.redFlagCount} red flag${summary.redFlagCount === 1 ? "" : "s"}`,
    );
  }
  if (summary.watchCount > 0) {
    parts.push(
      `${summary.watchCount} watch${summary.watchCount === 1 ? "" : "es"}`,
    );
  }
  if (summary.lowConfidenceCount > 0) {
    parts.push(
      `${summary.lowConfidenceCount} need${summary.lowConfidenceCount === 1 ? "s" : ""} confirmation`,
    );
  }
  if (summary.unknownCount > 0) {
    parts.push(
      `${summary.unknownCount} unknown${summary.unknownCount === 1 ? "" : "s"}`,
    );
  }
  if (summary.notFoundCount > 0) {
    parts.push(`${summary.notFoundCount} not found`);
  }
  if (summary.checklistCount > 0) {
    parts.push(
      `${summary.checklistCount} doc request${summary.checklistCount === 1 ? "" : "s"}`,
    );
  }
  return parts.join(" · ");
}

export function OutcomeSummary({ summary }: OutcomeSummaryProps) {
  const counts = countLine(summary);
  const reasonsDiffer = summary.fullReasons.some(
    (full) => shortenOutcomeReason(full) !== full,
  );

  return (
    <div className="mt-5 rounded-md border border-border/80 bg-background/40 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        Screening outcome
      </p>
      <p
        className={`mt-1 text-xl font-semibold ${OUTCOME_CLASS[summary.outcome]}`}
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        {OUTCOME_LABELS[summary.outcome]}
      </p>
      {counts ? (
        <p className="mt-1 text-sm text-muted">{counts}</p>
      ) : null}

      {summary.primaryReasons.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground">
          {summary.primaryReasons.map((reason, i) => (
            <li key={`p-${i}-${reason}`}>{reason}</li>
          ))}
        </ul>
      )}

      {summary.softReasons.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          {summary.softReasons.map((reason, i) => (
            <li key={`s-${i}-${reason}`}>{reason}</li>
          ))}
        </ul>
      )}

      {reasonsDiffer ? (
        <details className="mt-2 text-sm text-muted">
          <summary className="cursor-pointer font-medium text-accent hover:underline">
            Full outcome reasons
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {summary.fullReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="mt-2 text-xs text-muted">
        Screening only — “No hard blockers on this screen” is not a clean bill
        of health. These labels are not legal, financial, or insurance advice.
      </p>
    </div>
  );
}
