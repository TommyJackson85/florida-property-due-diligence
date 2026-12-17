"use client";

import { useEffect, useRef, useState } from "react";
import {
  countCompareDiffers,
  filterCompareRows,
  type CompareRow,
} from "@/lib/report/compare-summary";

type CompareScrollTableProps = {
  rows: CompareRow[];
};

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {direction === "left" ? (
        <path d="M12.5 4.5 7 10l5.5 5.5" />
      ) : (
        <path d="M7.5 4.5 13 10l-5.5 5.5" />
      )}
    </svg>
  );
}

export function CompareScrollTable({ rows }: CompareScrollTableProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [differsOnly, setDiffersOnly] = useState(false);

  const differCount = countCompareDiffers(rows);
  const visibleRows = filterCompareRows(rows, { differsOnly });

  function updateScrollState() {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const overflow = maxScroll > 2;
    setHasOverflow(overflow);
    setCanScrollLeft(overflow && el.scrollLeft > 2);
    setCanScrollRight(overflow && maxScroll - el.scrollLeft > 2);
  }

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateScrollState();

    const observer = new ResizeObserver(() => updateScrollState());
    observer.observe(el);
    el.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [visibleRows.length, differsOnly]);

  useEffect(() => {
    // Paper copies should include matching rows — equal never means safe.
    function onBeforePrint() {
      setDiffersOnly(false);
    }
    window.addEventListener("beforeprint", onBeforePrint);
    return () => window.removeEventListener("beforeprint", onBeforePrint);
  }, []);

  function scrollByDirection(direction: -1 | 1) {
    scrollerRef.current?.scrollBy({
      left: direction * 200,
      behavior: "smooth",
    });
  }

  return (
    <div className="overflow-hidden rounded-md border border-accent/30 bg-[#dcecf1] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-accent/20 px-3 py-2">
        <p className="text-xs text-muted">
          {differsOnly
            ? `${differCount} differing row${differCount === 1 ? "" : "s"} (matching rows hidden — equal never means safe)`
            : hasOverflow
              ? "Scroll sideways to see Field, A, and B columns"
              : "Field-by-field comparison"}
        </p>
        <div className="flex flex-wrap items-center gap-2 print-hide">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={differsOnly}
              onChange={(event) => setDiffersOnly(event.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--accent,#0f6e7c)]"
            />
            Differs only
          </label>
          {hasOverflow ? (
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label="Scroll comparison table"
            >
              <button
                type="button"
                aria-label="Scroll table left"
                disabled={!canScrollLeft}
                onClick={() => scrollByDirection(-1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-accent/25 bg-panel/80 text-accent transition hover:border-accent hover:bg-panel disabled:cursor-default disabled:border-border disabled:bg-panel/40 disabled:text-muted/50"
              >
                <ChevronIcon direction="left" />
              </button>
              <button
                type="button"
                aria-label="Scroll table right"
                disabled={!canScrollRight}
                onClick={() => scrollByDirection(1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-accent/25 bg-panel/80 text-accent transition hover:border-accent hover:bg-panel disabled:cursor-default disabled:border-border disabled:bg-panel/40 disabled:text-muted/50"
              >
                <ChevronIcon direction="right" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="relative">
        {canScrollLeft ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 z-10 flex w-10 items-center justify-start bg-gradient-to-r from-[#dcecf1] via-[#dcecf1]/90 to-transparent pl-1"
          >
            <span className="rounded-full bg-accent/15 p-1 text-accent">
              <ChevronIcon direction="left" />
            </span>
          </div>
        ) : null}
        {canScrollRight ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-end bg-gradient-to-l from-[#dcecf1] via-[#dcecf1]/90 to-transparent pr-1"
          >
            <span className="rounded-full bg-accent/15 p-1 text-accent">
              <ChevronIcon direction="right" />
            </span>
          </div>
        ) : null}

        <div
          ref={scrollerRef}
          className="overflow-x-auto"
          tabIndex={0}
          aria-label="Comparison table"
        >
          {visibleRows.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted">
              No differing rows in this compare. Matching values still do not
              mean safe — open each full report before deciding.
            </p>
          ) : (
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-b border-accent/20 text-xs uppercase tracking-wide text-muted">
                  <th className="px-3 py-2 font-medium">Field</th>
                  <th className="px-3 py-2 font-medium">A</th>
                  <th className="px-3 py-2 font-medium">B</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr
                    key={row.key}
                    className={
                      row.differs
                        ? "border-b border-accent/15 bg-accent/10"
                        : "border-b border-accent/15"
                    }
                  >
                    <td className="px-3 py-2 font-medium text-foreground">
                      {row.label}
                      {row.differs ? (
                        <span className="ml-2 text-xs font-semibold text-accent">
                          differs
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-foreground">{row.left}</td>
                    <td className="px-3 py-2 text-foreground">{row.right}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
