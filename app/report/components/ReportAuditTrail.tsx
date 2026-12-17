import type { Report } from "@/lib/types/report";

type ReportAuditTrailProps = {
  report: Report;
};

function snapshotLine(report: Report): string {
  const { snapshots } = report.audit;
  const parts = [
    snapshots.dbprCondo ? `DBPR condo ${snapshots.dbprCondo}` : null,
    snapshots.dbprSirs ? `DBPR SIRS ${snapshots.dbprSirs}` : null,
    snapshots.sunbiz ? `Sunbiz ${snapshots.sunbiz}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "No local snapshot dates recorded";
}

/**
 * Compact reproducibility block: report ID, rules version, snapshots, content hash.
 */
export function ReportAuditTrail({ report }: ReportAuditTrailProps) {
  return (
    <div className="mt-4 rounded-md border border-border/70 bg-background/30 px-3 py-2 text-xs text-muted">
      <p className="font-medium uppercase tracking-wide text-muted">
        Audit trail
      </p>
      <dl className="mt-1.5 grid gap-1 sm:grid-cols-2">
        <div>
          <dt className="inline text-muted">Report ID · </dt>
          <dd className="inline font-mono text-foreground">{report.reportId}</dd>
        </div>
        <div>
          <dt className="inline text-muted">Rules · </dt>
          <dd className="inline font-mono text-foreground">
            {report.audit.rulesVersion}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="inline text-muted">Snapshots · </dt>
          <dd className="inline text-foreground">{snapshotLine(report)}</dd>
        </div>
        <div className="sm:col-span-2 break-all">
          <dt className="inline text-muted">Content hash · </dt>
          <dd className="inline font-mono text-foreground">
            {report.audit.contentHash}
          </dd>
        </div>
      </dl>
    </div>
  );
}
