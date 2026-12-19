import { AttributionNotices } from "@/app/components/AttributionNotices";
import { REPORT_DISCLAIMER } from "@/lib/report/disclaimer";

type ReportFooterProps = {
  notices?: readonly string[];
};

export function ReportFooter({ notices = [] }: ReportFooterProps) {
  return (
    <footer className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted">
      <p>{REPORT_DISCLAIMER}</p>
      <AttributionNotices notices={notices} className="mt-2 space-y-1" />
    </footer>
  );
}
