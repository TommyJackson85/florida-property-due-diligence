import { describe, expect, it } from "vitest";
import { buildLitigationAssist } from "@/lib/providers/litigation/assist";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import {
  buildLitigationFinding,
  mergeLitigationFinding,
} from "./litigation-findings";

describe("buildLitigationFinding", () => {
  it("stays unknown with watch severity and assist links", () => {
    const assist = buildLitigationAssist({
      county: "Miami-Dade",
      managingEntityName: "BYRON MARINA ASSN INC",
    });
    const finding = buildLitigationFinding(assist);
    expect(finding.key).toBe("litigation");
    expect(finding.status).toBe("unknown");
    expect(finding.severity).toBe("watch");
    expect(finding.value?.toLowerCase()).toContain("not auto-queried");
    expect(finding.value?.toLowerCase()).not.toMatch(/no litigation|clear/);
    expect(finding.links?.length).toBeGreaterThan(0);
    expect(finding.links?.[0]?.url).toContain("miamidadeclerk.gov");
  });
});

describe("mergeLitigationFinding", () => {
  it("replaces the skeleton litigation key", () => {
    const skeleton = buildSkeletonFindings("2026-12-14T12:00:00.000Z");
    const finding = buildLitigationFinding(
      buildLitigationAssist({
        county: "Broward",
        managingEntityName: "EXAMPLE ASSN",
      }),
    );
    const merged = mergeLitigationFinding(skeleton, finding);
    const lit = merged.find((f) => f.key === "litigation");
    expect(lit?.severity).toBe("watch");
    expect(lit?.links?.some((l) => l.url.includes("browardclerk"))).toBe(true);
  });
});
