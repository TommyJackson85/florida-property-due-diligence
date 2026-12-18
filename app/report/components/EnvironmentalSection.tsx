import type { Finding } from "@/lib/types/report";
import { FindingRow } from "./FindingRow";

type EnvironmentalSectionProps = {
  findings: Finding[];
};

/**
 * Collapsed-by-default supplemental GIS context. Not a core screening gate.
 */
export function EnvironmentalSection({ findings }: EnvironmentalSectionProps) {
  if (findings.length === 0) return null;

  const watchOrFlag = findings.filter(
    (f) => f.severity === "watch" || f.severity === "red_flag",
  ).length;
  const unknownCount = findings.filter((f) => f.status === "unknown").length;

  return (
    <details
      className="border-t border-border pt-4 print:border-border"
      open={watchOrFlag > 0}
    >
      <summary className="cursor-pointer marker:text-muted [&::-webkit-details-marker]:text-muted">
        <span
          className="text-sm font-semibold text-foreground"
          style={{ fontFamily: "var(--font-display), Georgia, serif" }}
        >
          Environmental context
        </span>
        <span className="ml-2 text-xs text-muted">
          supplemental · {findings.length} item
          {findings.length === 1 ? "" : "s"}
          {unknownCount > 0 ? ` · ${unknownCount} unknown` : ""}
          {watchOrFlag > 0 ? ` · ${watchOrFlag} watch/flag` : ""}
        </span>
        <p className="mt-1 mb-2 text-xs font-normal text-muted">
          Legacy FDEP / USFWS GIS layers for context only. These do not alone
          change the screening outcome label. Expand for details.
        </p>
      </summary>
      <ul className="mt-2 space-y-2">
        {findings.map((finding) => (
          <FindingRow key={finding.key} finding={finding} />
        ))}
      </ul>
    </details>
  );
}
