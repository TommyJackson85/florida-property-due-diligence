import { describe, expect, it } from "vitest";
import {
  buildComparePrintHeadline,
  buildComparePrintProvenance,
  buildComparePrintSnapshots,
} from "./compare-print";

describe("compare-print", () => {
  it("builds print masthead, provenance, and snapshot lines", () => {
    const left = {
      address: "A St, Miami, FL",
      outcomeLabel: "Needs document review",
      reportId: "scr_a",
      snapshotsLine: "DBPR condo 2026-12-01",
    };
    const right = {
      address: "B St, Miami, FL",
      outcomeLabel: "No hard blockers on this screen",
      reportId: "scr_b",
      snapshotsLine: "none recorded",
    };
    expect(buildComparePrintHeadline(left, right)).toBe(
      "Compare: Needs document review (A St, Miami, FL) vs No hard blockers on this screen (B St, Miami, FL)",
    );
    expect(buildComparePrintProvenance(left, right)).toContain("scr_a");
    expect(buildComparePrintProvenance(left, right)).toContain("scr_b");
    expect(buildComparePrintProvenance(left, right)).toContain(
      "never count as safe",
    );
    expect(buildComparePrintProvenance(left, right)).toContain(
      "not legal, financial, or insurance advice",
    );
    expect(buildComparePrintSnapshots(left, right)).toBe(
      "Snapshots A: DBPR condo 2026-12-01 · B: none recorded",
    );
  });
});
