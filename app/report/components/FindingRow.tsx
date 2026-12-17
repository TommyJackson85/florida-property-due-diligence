import type { Finding, MatchConfidence } from "@/lib/types/report";

const STATUS_LABEL: Record<Finding["status"], string> = {
  found: "Found",
  not_found: "Not found",
  unknown: "Unknown",
};

const SEVERITY_CLASS: Record<Finding["severity"], string> = {
  info: "text-muted",
  watch: "text-accent",
  red_flag: "text-danger",
};

const SEVERITY_EDGE: Record<Finding["severity"], string> = {
  info: "border-l-border",
  watch: "border-l-accent",
  red_flag: "border-l-danger",
};

const CONFIDENCE_LABEL: Record<MatchConfidence, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence — needs confirmation",
};

function formatRetrievedAt(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(iso)) + " UTC"
    );
  } catch {
    return iso;
  }
}

type FindingRowProps = {
  finding: Finding;
};

export function FindingRow({ finding }: FindingRowProps) {
  const confidence = finding.matchConfidence ?? null;
  const matchMethod = finding.matchMethod?.trim() || null;

  return (
    <li
      className={`rounded-md border border-border/70 border-l-2 ${SEVERITY_EDGE[finding.severity]} px-3 py-2`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium text-foreground">{finding.label}</p>
        <span
          className={`text-xs font-semibold tracking-wide ${SEVERITY_CLASS[finding.severity]}`}
        >
          {STATUS_LABEL[finding.status]}
          {finding.severity === "red_flag"
            ? " · Red flag"
            : finding.severity === "watch"
              ? " · Watch"
              : ""}
        </span>
      </div>
      <p className="mt-1 text-sm text-foreground">
        {finding.value ?? (
          <span className="text-muted">
            {finding.status === "not_found"
              ? "Not found in source"
              : "Unknown — not yet verified from a public source"}
          </span>
        )}
      </p>
      {finding.links && finding.links.length > 0 ? (
        <ul className="mt-2 space-y-1 text-sm">
          {finding.links.map((link) => (
            <li key={link.url}>
              <a
                href={link.url}
                className="font-medium text-accent underline-offset-2 hover:underline"
                target="_blank"
                rel="noreferrer"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2 space-y-0.5 border-t border-border/50 pt-2 text-xs text-muted">
        <p>
          Source: {finding.source}
          {finding.sourceUrl ? (
            <>
              {" · "}
              <a
                href={finding.sourceUrl}
                className="text-accent underline-offset-2 hover:underline"
                target="_blank"
                rel="noreferrer"
              >
                Source link
              </a>
            </>
          ) : null}
        </p>
        <p>Retrieved {formatRetrievedAt(finding.retrievedAt)}</p>
        {matchMethod ? <p>Match: {matchMethod}</p> : null}
        {confidence ? (
          <p
            className={
              confidence === "low" ? "font-medium text-accent" : undefined
            }
          >
            {CONFIDENCE_LABEL[confidence]}
          </p>
        ) : null}
      </div>
    </li>
  );
}
