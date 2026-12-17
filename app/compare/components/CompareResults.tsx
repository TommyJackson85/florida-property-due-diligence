import Link from "next/link";
import {
  OUTCOME_LABELS,
  type ScreeningOutcome,
} from "@/lib/types/report";
import type {
  CompareRow,
  CompareSideSummary,
} from "@/lib/report/compare-summary";
import { buildReportSharePath } from "@/lib/report/share-link";
import { CopyCompareLink } from "./CopyCompareLink";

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
      {href ? (
        <p className="mt-1 text-sm">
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
  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Share re-runs both live lookups — addresses only, no notes or marks.
        </p>
        <CopyCompareLink addressA={left.address} addressB={right.address} />
      </div>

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

      <div className="overflow-x-auto rounded-md border border-border bg-panel">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2 font-medium">Field</th>
              <th className="px-3 py-2 font-medium">A</th>
              <th className="px-3 py-2 font-medium">B</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.key}
                className={
                  row.differs
                    ? "border-b border-border/70 bg-accent/5"
                    : "border-b border-border/70"
                }
              >
                <td className="px-3 py-2 font-medium text-foreground">
                  {row.label}
                  {row.differs ? (
                    <span className="ml-2 text-xs font-semibold text-accent">
                      differs
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-foreground">{row.left}</td>
                <td className="px-3 py-2 text-foreground">{row.right}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted">
        Highlighted rows differ. Unknown / not found never count as safe — open
        each full report before deciding.
      </p>
    </div>
  );
}
