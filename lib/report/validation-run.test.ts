import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { VALIDATION_CASES } from "@/lib/report/validation-cases";
import {
  formatValidationMarkdown,
  runValidationSuite,
} from "@/lib/report/validation-run";

const shouldRun =
  process.env.VALIDATION_RUN === "1" || process.env.VALIDATION_WRITE === "1";

describe.runIf(shouldRun)("condo screening validation suite", () => {
  it("runs curated real-building cases with soft structural expectations", async () => {
    const report = await runValidationSuite(VALIDATION_CASES);

    expect(report.caseCount).toBe(VALIDATION_CASES.length);
    expect(report.passedCount + report.failedCount).toBe(report.caseCount);

    const markdown = formatValidationMarkdown(report);
    expect(markdown).toContain("Condo screening validation run");
    expect(markdown).toContain("Murano Grande");

    if (process.env.VALIDATION_WRITE === "1") {
      const outDir = path.join(process.cwd(), "data/validation");
      await mkdir(outDir, { recursive: true });
      await writeFile(
        path.join(outDir, "latest.json"),
        `${JSON.stringify(report, null, 2)}\n`,
        "utf8",
      );
      await writeFile(path.join(outDir, "latest.md"), markdown, "utf8");
      // eslint-disable-next-line no-console
      console.log(`Wrote data/validation/latest.json and latest.md`);
      // eslint-disable-next-line no-console
      console.log(markdown);
    }

    if (report.failedCount > 0) {
      const detail = report.results
        .filter((r) => !r.passed)
        .map((r) => `${r.id}: ${r.failures.join("; ")}`)
        .join("\n");
      expect.fail(
        `${report.failedCount} validation case(s) failed:\n${detail}`,
      );
    }
  }, 300_000);
});
