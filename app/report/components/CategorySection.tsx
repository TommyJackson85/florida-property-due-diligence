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

  return (
    <section className="border-t border-border pt-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          {CATEGORY_LABELS[category]}
        </h3>
        <p className="text-xs text-muted">
          {findings.length} item{findings.length === 1 ? "" : "s"}
          {unknownCount > 0 ? ` · ${unknownCount} unknown` : ""}
          {watchOrFlag > 0 ? ` · ${watchOrFlag} watch/flag` : ""}
        </p>
      </div>
      {findings.length === 0 ? (
        <p className="text-sm text-muted">No findings in this category yet.</p>
      ) : (
        <ul className="space-y-2">
          {findings.map((finding) => (
            <FindingRow key={finding.key} finding={finding} />
          ))}
        </ul>
      )}
    </section>
  );
}
