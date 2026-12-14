const REPORT_DISCLAIMER =
  "Screening result based on public records. Informational only, not legal, financial or insurance advice. Uses FEMA National Flood Hazard Layer data; not endorsed by FEMA. Verify with a licensed professional.";

export function ReportFooter() {
  return (
    <footer className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted">
      {REPORT_DISCLAIMER}
    </footer>
  );
}
