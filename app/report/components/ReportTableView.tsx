"use client";

import type { Report } from "@/lib/types/report";
import {
  buildReportCsvMeta,
  buildReportTableRows,
  reportCsvFilename,
  serializeReportCsv,
  type ReportTableRow,
} from "@/lib/report/table-export";

type ReportTableViewProps = {
  report: Report;
};

function downloadCsv(report: Report, rows: ReportTableRow[]) {
  const csv = serializeReportCsv(rows, buildReportCsvMeta(report));
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = reportCsvFilename(report.address);
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ReportTableView({ report }: ReportTableViewProps) {
  const rows = buildReportTableRows(report);

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3
            className="text-sm font-semibold text-foreground"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            Findings table
          </h3>
          <p className="mt-1 text-xs text-muted">
            Spreadsheet-friendly view with match confidence. Unknown / not found
            / document requests are never clearance. CSV includes report ID and
            content hash for reproducibility.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(report, rows)}
          className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent print-hide"
        >
          Download CSV (Excel)
        </button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-md border border-border">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-background/50 text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2 font-medium">Section</th>
              <th className="px-3 py-2 font-medium">Category</th>
              <th className="px-3 py-2 font-medium">Label</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Value / reason</th>
              <th className="px-3 py-2 font-medium">Severity</th>
              <th className="px-3 py-2 font-medium">Confidence</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.section}-${row.key}`}
                className="border-b border-border/70 align-top"
              >
                <td className="px-3 py-2 text-muted">{row.section}</td>
                <td className="px-3 py-2 text-muted">{row.category}</td>
                <td className="px-3 py-2 font-medium text-foreground">
                  {row.label}
                </td>
                <td className="px-3 py-2 text-foreground">{row.status}</td>
                <td className="px-3 py-2 text-foreground">
                  {row.value || "—"}
                </td>
                <td className="px-3 py-2 text-muted">{row.severity}</td>
                <td
                  className={`px-3 py-2 ${
                    row.matchConfidence === "low"
                      ? "font-medium text-accent"
                      : "text-muted"
                  }`}
                >
                  {row.matchConfidence || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
