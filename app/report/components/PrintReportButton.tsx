"use client";

export function PrintReportButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-md border border-border bg-background px-3.5 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent print:hidden"
    >
      Print
    </button>
  );
}
