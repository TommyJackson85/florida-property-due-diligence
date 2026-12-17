"use client";

import type {
  CompareRow,
  CompareSideSummary,
} from "@/lib/report/compare-summary";
import {
  compareCsvFilename,
  serializeCompareCsv,
} from "@/lib/report/compare-export";

type DownloadCompareCsvProps = {
  left: CompareSideSummary;
  right: CompareSideSummary;
  rows: CompareRow[];
};

function downloadCompareCsv(
  left: CompareSideSummary,
  right: CompareSideSummary,
  rows: CompareRow[],
) {
  const csv = serializeCompareCsv(rows, left, right);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = compareCsvFilename(left.address, right.address);
  anchor.click();
  URL.revokeObjectURL(url);
}

export function DownloadCompareCsv({
  left,
  right,
  rows,
}: DownloadCompareCsvProps) {
  return (
    <button
      type="button"
      onClick={() => downloadCompareCsv(left, right, rows)}
      className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent print-hide"
    >
      Download CSV (Excel)
    </button>
  );
}
