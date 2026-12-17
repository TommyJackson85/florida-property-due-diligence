/**
 * Live validation runner: buildParcelReport + soft structural expectations.
 */

import { buildParcelReport } from "@/lib/report/build-parcel-report";
import {
  VALIDATION_CASES,
  type ValidationCase,
  type ValidationExpectation,
} from "@/lib/report/validation-cases";
import type { Finding, Report, ScreeningOutcome } from "@/lib/types/report";

export type ValidationFindingSummary = {
  key: string;
  label: string;
  status: Finding["status"];
  severity: Finding["severity"];
  value: string | null;
};

export type ValidationCaseResult = {
  id: string;
  label: string;
  address: string;
  ok: boolean;
  error: string | null;
  matchedAddress: string | null;
  outcome: ScreeningOutcome | null;
  outcomeReasons: string[];
  checklistCount: number;
  warnings: string[];
  findings: ValidationFindingSummary[];
  passed: boolean;
  failures: string[];
  elapsedMs: number;
};

export type ValidationRunReport = {
  ranAt: string;
  caseCount: number;
  passedCount: number;
  failedCount: number;
  results: ValidationCaseResult[];
};

function findingByKey(findings: Finding[], key: string): Finding | undefined {
  return findings.find((f) => f.key === key);
}

function includesAny(haystack: string | null | undefined, needles: string[]): boolean {
  if (!haystack) return false;
  const upper = haystack.toUpperCase();
  return needles.some((n) => upper.includes(n.toUpperCase()));
}

function evaluateExpectations(
  expectation: ValidationExpectation,
  input: {
    ok: boolean;
    error: string | null;
    report: Report | null;
  },
): string[] {
  const failures: string[] = [];

  if (expectation.ok != null && input.ok !== expectation.ok) {
    failures.push(
      `expected ok=${expectation.ok}, got ok=${input.ok}${
        input.error ? ` (${input.error})` : ""
      }`,
    );
  }

  if (expectation.errorIncludes) {
    if (!input.error || !input.error.includes(expectation.errorIncludes)) {
      failures.push(
        `expected error to include "${expectation.errorIncludes}", got ${
          input.error ? JSON.stringify(input.error) : "null"
        }`,
      );
    }
  }

  if (!input.ok || !input.report) {
    return failures;
  }

  const report = input.report;

  if (
    expectation.outcomes &&
    !expectation.outcomes.includes(report.outcome)
  ) {
    failures.push(
      `expected outcome in [${expectation.outcomes.join(", ")}], got ${
        report.outcome
      }`,
    );
  }

  if (expectation.findingStatus) {
    for (const [key, expected] of Object.entries(expectation.findingStatus)) {
      const finding = findingByKey(report.findings, key);
      const allowed = Array.isArray(expected) ? expected : [expected];
      if (!finding) {
        failures.push(`missing finding key "${key}"`);
        continue;
      }
      if (!allowed.includes(finding.status)) {
        failures.push(
          `finding ${key}: expected status in [${allowed.join(", ")}], got ${
            finding.status
          }`,
        );
      }
    }
  }

  if (expectation.floodValueIncludesAny) {
    const flood = findingByKey(report.findings, "flood_zone");
    if (
      !includesAny(flood?.value ?? flood?.status, expectation.floodValueIncludesAny)
    ) {
      failures.push(
        `flood_zone value did not include any of [${expectation.floodValueIncludesAny.join(
          ", ",
        )}]: ${flood?.value ?? flood?.status ?? "missing"}`,
      );
    }
  }

  if (expectation.dbprValueIncludesAny) {
    const dbpr = findingByKey(report.findings, "dbpr_condo_project");
    if (
      !includesAny(dbpr?.value ?? "", expectation.dbprValueIncludesAny)
    ) {
      failures.push(
        `dbpr_condo_project value did not include any of [${expectation.dbprValueIncludesAny.join(
          ", ",
        )}]: ${dbpr?.value ?? dbpr?.status ?? "missing"}`,
      );
    }
  }

  if (expectation.checklistNonEmpty && report.checklist.length === 0) {
    failures.push("expected a non-empty document checklist");
  }

  return failures;
}

function summarizeFindings(findings: Finding[]): ValidationFindingSummary[] {
  const keys = [
    "dbpr_condo_project",
    "sirs_filing",
    "association_standing",
    "flood_zone",
    "milestone_inspection",
    "property_use",
    "year_built",
    "litigation",
    // Document-request assist (never invent amounts / master policy).
    "special_assessment",
    "association_dues",
    "master_insurance",
  ];
  return keys
    .map((key) => findingByKey(findings, key))
    .filter((f): f is Finding => Boolean(f))
    .map((f) => ({
      key: f.key,
      label: f.label,
      status: f.status,
      severity: f.severity,
      value: f.value,
    }));
}

/**
 * Run one validation case against live providers / snapshots.
 */
export async function runValidationCase(
  validationCase: ValidationCase,
): Promise<ValidationCaseResult> {
  const started = Date.now();
  const built = await buildParcelReport(validationCase.address);
  const elapsedMs = Date.now() - started;

  if (!built.ok) {
    const failures = evaluateExpectations(validationCase.expect, {
      ok: false,
      error: built.error,
      report: null,
    });
    return {
      id: validationCase.id,
      label: validationCase.label,
      address: validationCase.address,
      ok: false,
      error: built.error,
      matchedAddress: null,
      outcome: null,
      outcomeReasons: [],
      checklistCount: 0,
      warnings: [],
      findings: [],
      passed: failures.length === 0,
      failures,
      elapsedMs,
    };
  }

  const failures = evaluateExpectations(validationCase.expect, {
    ok: true,
    error: null,
    report: built.report,
  });

  return {
    id: validationCase.id,
    label: validationCase.label,
    address: validationCase.address,
    ok: true,
    error: null,
    matchedAddress: built.report.address,
    outcome: built.report.outcome,
    outcomeReasons: built.report.outcomeReasons,
    checklistCount: built.report.checklist.length,
    warnings: built.warnings,
    findings: summarizeFindings(built.report.findings),
    passed: failures.length === 0,
    failures,
    elapsedMs,
  };
}

/**
 * Run the full curated validation suite sequentially (be kind to upstreams).
 */
export async function runValidationSuite(
  cases: readonly ValidationCase[] = VALIDATION_CASES,
): Promise<ValidationRunReport> {
  const results: ValidationCaseResult[] = [];
  for (const validationCase of cases) {
    results.push(await runValidationCase(validationCase));
  }
  const passedCount = results.filter((r) => r.passed).length;
  return {
    ranAt: new Date().toISOString(),
    caseCount: results.length,
    passedCount,
    failedCount: results.length - passedCount,
    results,
  };
}

/**
 * Render a markdown summary suitable for README / PR notes.
 */
export function formatValidationMarkdown(report: ValidationRunReport): string {
  const lines: string[] = [
    `# Condo screening validation run`,
    ``,
    `Ran at **${report.ranAt}** — **${report.passedCount}/${report.caseCount}** cases passed.`,
    ``,
    `| Case | Address | Outcome | Result | Notes |`,
    `| --- | --- | --- | --- | --- |`,
  ];

  for (const result of report.results) {
    const outcome = result.outcome ?? "(error)";
    const status = result.passed ? "pass" : "FAIL";
    const note = result.ok
      ? `${result.checklistCount} checklist · ${result.elapsedMs}ms`
      : result.error ?? "error";
    lines.push(
      `| ${result.label} | ${result.matchedAddress ?? result.address} | ${outcome} | ${status} | ${note.replace(/\|/g, "/")} |`,
    );
  }

  lines.push(``, `## Failures`, ``);
  const failed = report.results.filter((r) => !r.passed);
  if (failed.length === 0) {
    lines.push(`None.`, ``);
  } else {
    for (const result of failed) {
      lines.push(`### ${result.label}`);
      for (const failure of result.failures) {
        lines.push(`- ${failure}`);
      }
      lines.push(``);
    }
  }

  lines.push(
    `## Disclaimer`,
    ``,
    `This validation run exercises public-record screening only. Pass/fail here means structural expectations held — not legal, financial, or insurance clearance. Continue is never a clean bill of health.`,
    ``,
  );

  return lines.join("\n");
}
