import type { ReactNode } from "react";

type Tone = "attention" | "ok" | "neutral";

type ResultSectionProps = {
  title: string;
  badge?: string;
  tone?: Tone;
  defaultOpen?: boolean;
  children: ReactNode;
};

const toneClass: Record<Tone, string> = {
  attention: "text-danger",
  ok: "text-ok",
  neutral: "text-muted",
};

export function ResultSection({
  title,
  badge,
  tone = "neutral",
  defaultOpen = false,
  children,
}: ResultSectionProps) {
  return (
    <details
      open={defaultOpen}
      className="group border-t border-border pt-3 open:pb-1"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md py-1 outline-none transition hover:bg-background/50 focus-visible:ring-2 focus-visible:ring-accent/30 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden
            className="text-muted transition group-open:rotate-90"
          >
            ▸
          </span>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        </span>
        {badge && (
          <span
            className={`shrink-0 text-xs font-semibold tracking-wide ${toneClass[tone]}`}
          >
            {badge}
          </span>
        )}
      </summary>
      <div className="mt-2 space-y-3 text-sm">{children}</div>
    </details>
  );
}
