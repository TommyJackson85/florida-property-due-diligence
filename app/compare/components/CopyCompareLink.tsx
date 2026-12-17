"use client";

import { useState } from "react";
import { buildCompareShareUrl } from "@/lib/report/share-link";

type CopyCompareLinkProps = {
  addressA: string;
  addressB: string;
};

export function CopyCompareLink({
  addressA,
  addressB,
}: CopyCompareLinkProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function onCopy() {
    const url = buildCompareShareUrl(
      window.location.origin,
      addressA,
      addressB,
    );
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
        : "Copy compare link";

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
