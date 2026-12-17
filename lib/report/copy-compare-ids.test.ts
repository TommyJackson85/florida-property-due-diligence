import { describe, expect, it } from "vitest";
import { buildCompareIdsClipboardText } from "./copy-compare-ids";

describe("copy-compare-ids", () => {
  it("builds clipboard text with both report IDs and hashes", () => {
    const text = buildCompareIdsClipboardText(
      {
        address: "A St, Miami, FL",
        reportId: "scr_a",
        rulesVersion: "1.0.0",
        contentHash: "hash_a",
        outcomeLabel: "Hold",
      },
      {
        address: "B St, Miami, FL",
        reportId: "scr_b",
        rulesVersion: "1.0.0",
        contentHash: "hash_b",
        outcomeLabel: "Continue",
      },
    );

    expect(text).toContain("Florida condo screening compare");
    expect(text).toContain("Address A:");
    expect(text).toContain("Report ID: scr_a");
    expect(text).toContain("Content hash: hash_a");
    expect(text).toContain("Address B:");
    expect(text).toContain("Report ID: scr_b");
    expect(text).toContain("Outcome: Continue");
    expect(text).not.toContain("http");
  });
});
