"use client";

import { useState } from "react";
import { buildReportShareUrl } from "@/lib/report/share-link";

type CopyReportLinkProps = {
  address: string;
};

export function CopyReportLink({ address }: CopyReportLinkProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function onCopy() {
    const url = buildReportShareUrl(window.location.origin, address);
    if (!url) {
      setStatus("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
      window.setTimeout(() => setStatus("idle"), 2500);
    }
  }

  const label =
    status === "copied"
      ? "Link copied"
      : status === "failed"
        ? "Copy failed"
        : "Copy link";

  return (
    <button
      type="button"
      onClick={onCopy}
      className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent"
      aria-live="polite"
    >
      {label}
    </button>
  );
}
