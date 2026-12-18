import { describe, expect, it } from "vitest";
import {
  buildSkeletonFindings,
  createPlaceholderFinding,
  groupFindingsByCategory,
  SKELETON_FINDING_SPECS,
} from "./placeholders";
import {
  FINDING_CATEGORIES,
  PRIMARY_FINDING_CATEGORIES,
} from "@/lib/types/report";

describe("createPlaceholderFinding", () => {
  it("defaults missing evidence to unknown with provenance fields", () => {
    const finding = createPlaceholderFinding({
      key: "sirs_filing",
      label: "SIRS filing",
      category: "reserves",
    });

    expect(finding.status).toBe("unknown");
    expect(finding.value).toBeNull();
    expect(finding.severity).toBe("info");
    expect(finding.source).toBe("Not yet queried");
    expect(finding.sourceUrl).toBe("");
    expect(finding.retrievedAt).toBe("1970-01-01T00:00:00.000Z");
  });

  it("does not treat unknown as safe or OK", () => {
    const finding = createPlaceholderFinding({
      key: "milestone_inspection",
      label: "Milestone inspection estimate",
      category: "structure",
      status: "unknown",
    });

    expect(finding.status).not.toBe("found");
    expect(String(finding.value ?? "").toLowerCase()).not.toMatch(
      /\b(ok|safe|compliant)\b/,
    );
  });

  it("preserves found values when status is found", () => {
    const finding = createPlaceholderFinding({
      key: "flood_zone",
      label: "FEMA flood zone",
      category: "flood",
      status: "found",
      value: "AE",
      severity: "watch",
      source: "FEMA National Flood Hazard Layer",
      sourceUrl: "https://www.fema.gov/national-flood-hazard-layer",
      retrievedAt: "2026-12-14T12:00:00.000Z",
    });

    expect(finding.status).toBe("found");
    expect(finding.value).toBe("AE");
    expect(finding.severity).toBe("watch");
    expect(finding.sourceUrl).toContain("fema.gov");
  });
});

describe("buildSkeletonFindings", () => {
  it("returns one unknown finding per skeleton key with required fields", () => {
    const retrievedAt = "2026-01-15T00:00:00.000Z";
    const findings = buildSkeletonFindings(retrievedAt);

    expect(findings).toHaveLength(SKELETON_FINDING_SPECS.length);

    for (const finding of findings) {
      expect(finding.status).toBe("unknown");
      expect(finding.value).toBeNull();
      expect(finding.source.length).toBeGreaterThan(0);
      expect(typeof finding.sourceUrl).toBe("string");
      expect(finding.retrievedAt).toBe(retrievedAt);
      expect(FINDING_CATEGORIES).toContain(finding.category);
    }
  });

  it("covers every primary screening category at least once", () => {
    const findings = buildSkeletonFindings();
    const categories = new Set(findings.map((f) => f.category));

    // Environmental context is live-only (collapsed section) — not in the skeleton.
    for (const category of PRIMARY_FINDING_CATEGORIES) {
      expect(categories.has(category)).toBe(true);
    }
    expect(categories.has("environmental")).toBe(false);
  });
});

describe("groupFindingsByCategory", () => {
  it("groups findings without dropping keys", () => {
    const findings = buildSkeletonFindings();
    const groups = groupFindingsByCategory(findings);
    const total = FINDING_CATEGORIES.reduce(
      (sum, category) => sum + groups[category].length,
      0,
    );

    expect(total).toBe(findings.length);
    expect(groups.structure.some((f) => f.key === "milestone_inspection")).toBe(
      true,
    );
    expect(groups.entity.some((f) => f.key === "association_standing")).toBe(
      true,
    );
    expect(groups.entity.some((f) => f.key === "dbpr_condo_project")).toBe(
      true,
    );
  });
});
