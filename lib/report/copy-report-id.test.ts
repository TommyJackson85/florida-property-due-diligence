import { describe, expect, it } from "vitest";
import { buildReportIdClipboardText } from "./copy-report-id";

describe("buildReportIdClipboardText", () => {
  it("includes report ID, address, rules, and content hash", () => {
    const text = buildReportIdClipboardText({
      reportId: "scr_abcdef0123456789abcd",
      address: "40 Alton Rd, Miami Beach, FL",
      audit: {
        rulesVersion: "1.1.0",
        contentHash: "abc123",
      },
    });
    expect(text).toContain("Report ID: scr_abcdef0123456789abcd");
    expect(text).toContain("Address: 40 Alton Rd, Miami Beach, FL");
    expect(text).toContain("Rules: 1.1.0");
    expect(text).toContain("Content hash: abc123");
  });
});
