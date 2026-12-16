import type { Finding, FindingCategory } from "@/lib/types/report";
import { CATEGORY_LABELS } from "@/lib/types/report";
import { FindingRow } from "./FindingRow";

type CategorySectionProps = {
  category: FindingCategory;
  findings: Finding[];
};

export function CategorySection({ category, findings }: CategorySectionProps) {
  const unknownCount = findings.filter((f) => f.status === "unknown").length;
  const watchOrFlag = findings.filter(
    (f) => f.severity === "watch" || f.severity === "red_flag",
  ).length;
  const hasSignal = watchOrFlag > 0 || unknownCount > 0;

  const meta = (
    <p className="text-xs text-muted">
      {findings.length} item{findings.length === 1 ? "" : "s"}
      {unknownCount > 0 ? ` · ${unknownCount} unknown` : ""}
      {watchOrFlag > 0 ? ` · ${watchOrFlag} watch/flag` : ""}
    </p>
  );

  const body =
    findings.length === 0 ? (
      <p className="text-sm text-muted">No findings in this category yet.</p>
    ) : (
      <ul className="space-y-2">
        {findings.map((finding) => (
          <FindingRow key={finding.key} finding={finding} />
        ))}
      </ul>
    );

  return (
    <details
      className="border-t border-border pt-4"
      open={hasSignal || findings.length === 0}
    >
      <summary className="mb-2 flex cursor-pointer flex-wrap items-baseline justify-between gap-2 marker:text-muted">
        <span
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          {CATEGORY_LABELS[category]}
        </span>
        {meta}
      </summary>
      {body}
    </details>
  );
}
