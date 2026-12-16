import { describe, expect, it } from "vitest";
import type { Finding } from "@/lib/types/report";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import { buildDocumentChecklist } from "./checklist";

const retrievedAt = "2026-12-14T12:00:00.000Z";

function withFinding(
  base: Finding[],
  patch: Partial<Finding> & Pick<Finding, "key">,
): Finding[] {
  return base.map((f) => (f.key === patch.key ? { ...f, ...patch } : f));
}

describe("buildDocumentChecklist", () => {
  it("adds condo baseline items when DBPR project is found", () => {
    let findings = buildSkeletonFindings(retrievedAt);
    findings = withFinding(findings, {
      key: "dbpr_condo_project",
      status: "found",
      value: "EXAMPLE CONDO (PR1) — Approved",
      severity: "info",
      source: "DBPR",
      sourceUrl: "https://example.com",
      retrievedAt,
    });
    const checklist = buildDocumentChecklist(findings);
    expect(checklist.some((i) => i.id === "estoppel")).toBe(true);
    expect(checklist.some((i) => i.id === "governing_docs")).toBe(true);
  });

  it("requests milestone and story docs when those findings are unknown", () => {
    const findings = buildSkeletonFindings(retrievedAt);
    const checklist = buildDocumentChecklist(findings);
    expect(checklist.some((i) => i.id === "milestone_report")).toBe(true);
    expect(checklist.some((i) => i.id === "story_count")).toBe(true);
  });

  it("still requests exact story count when stories are inferred ≥3 from SIRS", () => {
    let findings = buildSkeletonFindings(retrievedAt);
    findings = withFinding(findings, {
      key: "stories",
      status: "found",
      value:
        "At least 3 habitable stories (inferred — association appears on the DBPR SIRS list). Exact count not in the public extract — confirm in building docs",
      severity: "info",
      source: "Florida DBPR SIRS Reporting Database",
      sourceUrl: "https://example.com",
      retrievedAt,
    });
    const checklist = buildDocumentChecklist(findings);
    expect(checklist.some((i) => i.id === "story_count")).toBe(true);
  });

  it("requests flood docs for SFHA watch findings", () => {
    let findings = buildSkeletonFindings(retrievedAt);
    findings = withFinding(findings, {
      key: "flood_zone",
      status: "found",
      value: "Zone AE — inside Special Flood Hazard Area (SFHA)",
      severity: "watch",
      source: "FEMA",
      sourceUrl: "https://example.com",
      retrievedAt,
    });
    const checklist = buildDocumentChecklist(findings);
    const flood = checklist.find((i) => i.id === "flood_docs");
    expect(flood).toBeTruthy();
    expect(flood?.reason?.toLowerCase()).toContain("watch");
  });

  it("requests litigation disclosure while dockets stay unknown", () => {
    let findings = buildSkeletonFindings(retrievedAt);
    findings = withFinding(findings, {
      key: "litigation",
      status: "unknown",
      value: "Not auto-queried",
      severity: "watch",
      source: "manual",
      sourceUrl: "https://example.com",
      retrievedAt,
    });
    const checklist = buildDocumentChecklist(findings);
    expect(checklist.some((i) => i.id === "litigation_disclosure")).toBe(true);
  });

  it("does not invent a clear / no-docs-needed item", () => {
    const checklist = buildDocumentChecklist(buildSkeletonFindings(retrievedAt));
    expect(
      checklist.every(
        (i) =>
          !/cleared|no documents|nothing needed|all clear/i.test(i.label) &&
          !/cleared|all clear/i.test(i.reason ?? ""),
      ),
    ).toBe(true);
  });

  it("dedupes by id", () => {
    let findings = buildSkeletonFindings(retrievedAt);
    findings = withFinding(findings, {
      key: "dbpr_condo_project",
      status: "found",
      value: "CONDO",
      severity: "info",
      source: "DBPR",
      sourceUrl: "",
      retrievedAt,
    });
    findings = withFinding(findings, {
      key: "property_use",
      status: "found",
      value: "Condominium (DOR UC 004) — condominium",
      severity: "info",
      source: "DOR",
      sourceUrl: "",
      retrievedAt,
    });
    const checklist = buildDocumentChecklist(findings);
    const estoppels = checklist.filter((i) => i.id === "estoppel");
    expect(estoppels).toHaveLength(1);
  });
});
