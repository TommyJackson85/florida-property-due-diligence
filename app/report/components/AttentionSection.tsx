import type { Finding } from "@/lib/types/report";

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

function clipValue(value: string | null, max = 110): string | null {
  if (!value) return null;
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 40 ? lastSpace : max).trimEnd()}…`;
}

type AttentionSectionProps = {
  findings: Finding[];
};

/**
 * Compact “needs attention” list for scanability — watches, red flags,
 * material not-found items, and low-confidence matches that need confirmation.
 * Full detail stays in category sections.
 */
export function AttentionSection({ findings }: AttentionSectionProps) {
  if (findings.length === 0) {
    return (
      <section className="mt-5 border-t border-border pt-4">
        <h3
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          Needs attention
        </h3>
        <p className="mt-2 text-sm text-muted">
          No watch, red-flag, or low-confidence findings in this run — still
          verify the checklist and unknowns below.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-5 border-t border-border pt-4">
      <h3
        className="text-sm font-semibold text-foreground"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Needs attention
      </h3>
      <p className="mt-1 text-xs text-muted">
        {findings.length} high-signal item{findings.length === 1 ? "" : "s"} —
        details in the sections below.
      </p>
      <ul className="mt-3 space-y-2">
        {findings.map((finding) => {
          const clipped = clipValue(finding.value);
          const lowConfidence = finding.matchConfidence === "low";
          return (
            <li
              key={finding.key}
              className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/60 pb-2 last:border-b-0 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">{finding.label}</p>
                {clipped ? (
                  <p className="mt-0.5 text-sm text-muted">{clipped}</p>
                ) : null}
              </div>
              <span
                className={`shrink-0 text-xs font-semibold tracking-wide ${
                  lowConfidence && finding.severity === "info"
                    ? "text-accent"
                    : SEVERITY_CLASS[finding.severity]
                }`}
              >
                {STATUS_LABEL[finding.status]}
                {finding.severity === "red_flag"
                  ? " · Red flag"
                  : finding.severity === "watch"
                    ? " · Watch"
                    : ""}
                {lowConfidence ? " · Needs confirmation" : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
