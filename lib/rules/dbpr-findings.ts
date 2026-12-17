import type { DbprCondoLookupResult } from "@/lib/providers/dbpr/condo-registry";
import type { SirsLookupResult } from "@/lib/providers/dbpr/sirs";
import type { Finding } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";

function formatUnits(units: number | null): string {
  if (units == null) return "unit count not in extract";
  return `${units} unit${units === 1 ? "" : "s"}`;
}

/**
 * Pure mapper: DBPR condo registry lookup → Finding.
 * Secondary status is shown as raw DBPR text — never labeled "non-compliant".
 */
export function buildDbprCondoFinding(
  result: DbprCondoLookupResult,
): Finding {
  const { source, sourceUrl, retrievedAt } = result;

  if (result.status === "found" && result.match) {
    const m = result.match;
    const statusBits = [m.primaryStatus, m.secondaryStatus]
      .filter(Boolean)
      .join(" / ");
    const value = [
      `${m.condoName} (${m.projectNumber})`,
      formatUnits(m.units),
      m.recordedDate ? `recorded ${m.recordedDate}` : null,
      statusBits
        ? `DBPR status text (not a deal approval): ${statusBits}`
        : null,
      m.managingEntityNumber
        ? `managing entity ${m.managingEntityNumber}`
        : null,
    ]
      .filter(Boolean)
      .join(" — ");

    return withEvidence(
      {
        key: "dbpr_condo_project",
        label: "DBPR condo project",
        category: "entity",
        status: "found",
        value,
        severity: "info",
        source,
        sourceUrl,
        retrievedAt,
      },
      {
        matchMethod:
          "street address match (house number + street-core tokens)",
        matchConfidence: "medium",
      },
    );
  }

  if (result.status === "not_found") {
    return withEvidence(
      {
        key: "dbpr_condo_project",
        label: "DBPR condo project",
        category: "entity",
        status: "not_found",
        value: "Not found in the DBPR condominium extract for this address",
        severity: "watch",
        source,
        sourceUrl,
        retrievedAt,
      },
      {
        matchMethod:
          "no street-core address hit in loaded DBPR regional extract",
        matchConfidence: "high",
      },
    );
  }

  const reason = result.ambiguous
    ? "Multiple DBPR projects match this address — confirm the project number with the seller"
    : !result.regionLoaded
      ? "DBPR regional extract not loaded for this county — refresh snapshots or verify manually"
      : "DBPR condo match could not be confirmed";

  return withEvidence(
    {
      key: "dbpr_condo_project",
      label: "DBPR condo project",
      category: "entity",
      status: "unknown",
      value: reason,
      severity: "info",
      source,
      sourceUrl,
      retrievedAt,
    },
    {
      matchMethod: result.ambiguous
        ? "ambiguous among multiple street-address candidates"
        : "DBPR extract unavailable or match incomplete",
      matchConfidence: result.ambiguous ? "low" : "medium",
    },
  );
}

/**
 * Pure mapper: SIRS snapshot lookup → Finding.
 * Absence is "not found in the DBPR database" — never "non-compliant".
 */
export function buildSirsFinding(result: SirsLookupResult): Finding {
  const { source, sourceUrl, retrievedAt } = result;

  if (result.status === "found" && result.match) {
    const m = result.match;
    const bits = [
      m.associationName,
      m.projectName && m.projectName !== m.associationName
        ? `project ${m.projectName}`
        : null,
      m.projectNumber ? `license ${m.projectNumber}` : null,
      m.completedDate ? `completed ${m.completedDate}` : null,
      m.listPeriod === "pre_july_2025"
        ? "list: submitted prior to July 2025"
        : "list: submitted July 2025 or later",
      m.floors != null ? `${m.floors} floors (as submitted)` : null,
      m.constructionYear != null
        ? `construction year ${m.constructionYear} (as submitted)`
        : null,
    ].filter(Boolean);

    const byProject = result.matchedBy === "project_number";
    return withEvidence(
      {
        key: "sirs_filing",
        label: "SIRS filing",
        category: "reserves",
        status: "found",
        value: bits.join(" — "),
        severity: "info",
        source,
        sourceUrl,
        retrievedAt,
      },
      {
        matchMethod: byProject
          ? "matched by DBPR project number"
          : "matched by association / project name (phase-aware)",
        matchConfidence: byProject ? "high" : "medium",
      },
    );
  }

  if (result.status === "not_found") {
    return withEvidence(
      {
        key: "sirs_filing",
        label: "SIRS filing",
        category: "reserves",
        status: "not_found",
        value: "Not found in the DBPR database",
        severity: "watch",
        source,
        sourceUrl,
        retrievedAt,
      },
      {
        matchMethod: "no project-number or name hit in loaded SIRS snapshots",
        matchConfidence: "high",
      },
    );
  }

  const reason = !result.snapshotLoaded
    ? "SIRS snapshot not loaded — export from DBPR Qlik lists and refresh data/dbpr/sirs"
    : result.ambiguous
      ? "Multiple SIRS list rows could match — confirm filing with the association"
      : "SIRS filing status unknown";

  return withEvidence(
    {
      key: "sirs_filing",
      label: "SIRS filing",
      category: "reserves",
      status: "unknown",
      value: reason,
      severity: "info",
      source,
      sourceUrl,
      retrievedAt,
    },
    {
      matchMethod: result.ambiguous
        ? "ambiguous among multiple name candidates"
        : "SIRS snapshot unavailable or match incomplete",
      matchConfidence: result.ambiguous ? "low" : "medium",
    },
  );
}

export function buildDbprFindings(
  condo: DbprCondoLookupResult,
  sirs: SirsLookupResult,
): Finding[] {
  return [buildDbprCondoFinding(condo), buildSirsFinding(sirs)];
}

/** Merge DBPR findings into a full finding list by key (DBPR wins). */
export function mergeDbprFindings(
  base: Finding[],
  dbprFindings: Finding[],
): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  for (const finding of dbprFindings) {
    byKey.set(finding.key, finding);
  }
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  for (const finding of dbprFindings) {
    if (!seen.has(finding.key)) ordered.push(finding);
  }
  return ordered;
}
