import type { OutcomeTrigger } from "@/lib/types/report";

type WhyOutcomeSectionProps = {
  triggers: OutcomeTrigger[];
};

/**
 * Lists the exact rules / findings that drove continue / hold / pass.
 * Factual only — no advice.
 */
export function WhyOutcomeSection({ triggers }: WhyOutcomeSectionProps) {
  if (triggers.length === 0) return null;

  return (
    <div className="mt-4 rounded-md border border-border/80 bg-background/40 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        Why this outcome
      </p>
      <p className="mt-1 text-xs text-muted">
        Rules and findings that produced this continue / hold / pass result.
        Screening only — not legal, financial, or insurance advice.
      </p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-foreground">
        {triggers.map((item) => (
          <li key={`${item.ruleId}-${item.findingKey ?? ""}-${item.detail}`}>
            <span className="font-mono text-xs text-muted">{item.ruleId}</span>
            {item.findingLabel ? (
              <span className="text-muted"> · {item.findingLabel}</span>
            ) : null}
            <span className="block sm:inline sm:before:content-['—'] sm:before:mx-1">
              {item.detail}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
