import { describe, expect, it } from "vitest";
import { buildReportSharePath, buildReportShareUrl } from "./share-link";

describe("share-link helpers", () => {
  it("builds an encoded report path", () => {
    expect(buildReportSharePath("40 Alton Road, Miami Beach, FL")).toBe(
      "/report?address=40%20Alton%20Road%2C%20Miami%20Beach%2C%20FL",
    );
  });

  it("returns null for blank addresses", () => {
    expect(buildReportSharePath("   ")).toBeNull();
    expect(buildReportShareUrl("https://example.com", "")).toBeNull();
  });

  it("joins origin without a trailing slash", () => {
    expect(
      buildReportShareUrl(
        "https://example.com/",
        "100 SE 2nd St, Miami, FL",
      ),
    ).toBe(
      "https://example.com/report?address=100%20SE%202nd%20St%2C%20Miami%2C%20FL",
    );
  });
});
