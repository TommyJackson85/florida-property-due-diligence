export default function CompareLoading() {
  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida condo screening
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Compare screenings
      </h1>
      <div
        className="mt-6 rounded-md border border-border bg-panel px-4 py-5"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <p className="animate-pulse-soft text-sm text-accent">
          Running both screening lookups in parallel…
        </p>
        <p className="mt-2 text-xs text-muted">
          Two public-record assembles can take up to about 45 seconds.
        </p>
      </div>
    </div>
  );
}
