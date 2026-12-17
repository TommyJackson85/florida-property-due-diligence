"use client";

import { useState } from "react";
import type { CompareSideSummary } from "@/lib/report/compare-summary";
import { buildCompareIdsClipboardText } from "@/lib/report/copy-compare-ids";

type CopyCompareIdsProps = {
  left: CompareSideSummary;
  right: CompareSideSummary;
};

export function CopyCompareIds({ left, right }: CopyCompareIdsProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function onCopy() {
    const text = buildCompareIdsClipboardText(left, right);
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
      ? "IDs copied"
      : status === "failed"
        ? "Copy failed"
        : "Copy report IDs";

  return (
    <button
      type="button"
      onClick={onCopy}
      className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent print-hide"
      aria-live="polite"
    >
      {label}
    </button>
  );
}
