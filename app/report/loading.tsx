import { ScreeningLoadingStatus } from "./components/ScreeningLoadingStatus";

/**
 * Shown on hard navigations / first paint of `/report` while the server
 * assembles a screening (including `?address=` deep links).
 */
export default function ReportLoading() {
  return (
    <div className="animate-fade-up">
      <p className="mb-2 text-sm font-medium tracking-wide text-accent">
        Florida condo screening
      </p>
      <h1
        className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
        style={{ fontFamily: "var(--font-display), Georgia, serif" }}
      >
        Screening report
      </h1>
      <ScreeningLoadingStatus />
    </div>
  );
}
