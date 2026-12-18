import type { RiskSummaryItem } from "@/lib/risk-summary";

type RiskSummaryProps = {
  items: RiskSummaryItem[];
};

const toneClass = {
  attention: "border-danger/25 bg-danger/5 text-danger",
  ok: "border-ok/25 bg-ok/5 text-ok",
  neutral: "border-border bg-background/60 text-foreground",
} as const;

export function RiskSummary({ items }: RiskSummaryProps) {
  if (items.length === 0) return null;

  const attentionCount = items.filter((item) => item.tone === "attention").length;

  return (
    <div className="border-t border-border pt-3">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">At a glance</h3>
        <p className="text-xs text-muted">
          {attentionCount > 0
            ? `${attentionCount} item${attentionCount === 1 ? "" : "s"} to review`
            : "No attention-scored items on this pass — not a clean bill of health"}
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li
            key={item.id}
            className={`rounded-md border px-3 py-2 ${toneClass[item.tone]}`}
          >
            <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
              {item.label}
            </p>
            <p className="mt-0.5 text-sm font-medium">{item.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
