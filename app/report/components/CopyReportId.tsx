"use client";

import { useState } from "react";
import type { Report } from "@/lib/types/report";
import { buildReportIdClipboardText } from "@/lib/report/copy-report-id";

type CopyReportIdProps = {
  report: Pick<Report, "reportId" | "address" | "audit">;
};

export function CopyReportId({ report }: CopyReportIdProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function onCopy() {
    const text = buildReportIdClipboardText(report);
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
      window.setTimeout(() => setStatus("idle"), 2500);
    }
  }

  const label =
    status === "copied"
      ? "ID copied"
      : status === "failed"
        ? "Copy failed"
        : "Copy ID";

  return (
    <button
      type="button"
      onClick={onCopy}
      className="rounded border border-border/80 bg-background px-2 py-0.5 text-[11px] font-semibold text-foreground transition hover:border-accent hover:text-accent print-hide"
      aria-live="polite"
    >
      {label}
    </button>
  );
}
