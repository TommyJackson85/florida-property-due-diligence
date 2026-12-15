import { REPORT_DISCLAIMER } from "@/lib/report/disclaimer";

export function ReportFooter() {
  return (
    <footer className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted">
      {REPORT_DISCLAIMER}
    </footer>
  );
}
