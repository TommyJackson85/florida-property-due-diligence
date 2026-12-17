import { describe, expect, it } from "vitest";
import type { Finding } from "@/lib/types/report";
import {
  applyEvidenceGuards,
  enforceLowConfidenceNeverFound,
  withEvidence,
} from "./evidence";

const base: Finding = {
  key: "association_standing",
  label: "Association entity standing",
  category: "entity",
  status: "found",
  value: "EXAMPLE ASSN — ACTIVE",
  severity: "info",
  source: "test",
  sourceUrl: "https://example.com",
  retrievedAt: "2026-12-17T12:00:00.000Z",
};

describe("enforceLowConfidenceNeverFound", () => {
  it("leaves high/medium found rows alone", () => {
    const high = withEvidence(base, {
      matchMethod: "exact name",
      matchConfidence: "high",
    });
    expect(high.status).toBe("found");
    expect(high.matchConfidence).toBe("high");

    const medium = withEvidence(base, {
      matchMethod: "fuzzy name",
      matchConfidence: "medium",
    });
    expect(medium.status).toBe("found");
  });

  it("downgrades low-confidence found to unknown (never found)", () => {
    const next = enforceLowConfidenceNeverFound({
      ...base,
      matchMethod: "weak name overlap",
      matchConfidence: "low",
      severity: "red_flag",
    });
    expect(next.status).toBe("unknown");
    expect(next.severity).toBe("watch");
    expect(next.value).toMatch(/needs confirmation/i);
    expect(next.value).toContain("EXAMPLE ASSN");
  });

  it("is idempotent when already unknown", () => {
    const once = withEvidence(
      { ...base, status: "found" },
      { matchMethod: "weak", matchConfidence: "low" },
    );
    const twice = enforceLowConfidenceNeverFound(once);
    expect(twice).toEqual(once);
    expect(twice.status).toBe("unknown");
  });

  it("applyEvidenceGuards maps the list", () => {
    const guarded = applyEvidenceGuards([
      {
        ...base,
        matchConfidence: "low",
        matchMethod: "weak",
      },
      withEvidence(base, {
        matchMethod: "point-in-polygon",
        matchConfidence: "high",
      }),
    ]);
    expect(guarded[0]?.status).toBe("unknown");
    expect(guarded[1]?.status).toBe("found");
  });
});
