"use client";

import { type ReactNode, useState } from "react";
import type { Report } from "@/lib/types/report";
import { ReportTableView } from "./ReportTableView";

type ReportViewTabsProps = {
  report: Report;
  /** Standard narrative report body (outcome, checklist, map, findings). */
  reportView: ReactNode;
};

type TabId = "report" | "table";

const TABS: { id: TabId; label: string }[] = [
  { id: "report", label: "Report" },
  { id: "table", label: "Table" },
];

export function ReportViewTabs({ report, reportView }: ReportViewTabsProps) {
  const [tab, setTab] = useState<TabId>("report");

  return (
    <div>
      <div
        className="mt-5 flex gap-1 border-b border-border print-hide"
        role="tablist"
        aria-label="Report view"
      >
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              id={`report-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={
                selected
                  ? "-mb-px border-b-2 border-accent px-3 py-2 text-sm font-semibold text-accent"
                  : "px-3 py-2 text-sm font-medium text-muted transition hover:text-foreground"
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        aria-labelledby={`report-tab-${tab}`}
        className="mt-1"
      >
        {tab === "report" ? reportView : <ReportTableView report={report} />}
      </div>
    </div>
  );
}
