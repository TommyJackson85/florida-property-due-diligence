import { CompareLoadingStatus } from "./components/CompareLoadingStatus";

/**
 * Shown on hard navigations / first paint of `/compare` while both
 * screenings assemble (including `?a=` / `?b=` deep links).
 */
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
      <CompareLoadingStatus />
    </div>
  );
}
