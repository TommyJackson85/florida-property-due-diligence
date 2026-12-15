const REPORT_DISCLAIMER =
  "Screening result based on public records for Florida addresses only. Informational only — not legal, financial, or insurance advice. Continue is not a clean bill of health; Hold / Pass are screening labels, not underwriting. Uses FEMA NFHL, Florida DOR cadastral, DBPR condo/SIRS extracts, and Sunbiz quarterly nonprofit data; not endorsed by FEMA, FDOR, DBPR, or the Florida Division of Corporations. Verify with a licensed professional.";

export function ReportFooter() {
  return (
    <footer className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted">
      {REPORT_DISCLAIMER}
    </footer>
  );
}
