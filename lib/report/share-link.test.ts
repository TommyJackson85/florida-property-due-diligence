import { describe, expect, it } from "vitest";
import {
  buildCompareSharePath,
  buildCompareShareUrl,
  buildReportSharePath,
  buildReportShareUrl,
} from "./share-link";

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

  it("builds an encoded compare path for both addresses", () => {
    expect(
      buildCompareSharePath(
        "40 Alton Road, Miami Beach, FL",
        "100 SE 2nd St, Miami, FL",
      ),
    ).toBe(
      "/compare?a=40%20Alton%20Road%2C%20Miami%20Beach%2C%20FL&b=100%20SE%202nd%20St%2C%20Miami%2C%20FL",
    );
  });

  it("returns null when either compare address is blank", () => {
    expect(buildCompareSharePath("40 Alton", "  ")).toBeNull();
    expect(
      buildCompareShareUrl("https://example.com", "", "100 SE 2nd"),
    ).toBeNull();
  });

  it("joins compare origin without a trailing slash", () => {
    expect(
      buildCompareShareUrl(
        "https://example.com/",
        "40 Alton Road, Miami Beach, FL",
        "100 SE 2nd St, Miami, FL",
      ),
    ).toBe(
      "https://example.com/compare?a=40%20Alton%20Road%2C%20Miami%20Beach%2C%20FL&b=100%20SE%202nd%20St%2C%20Miami%2C%20FL",
    );
  });
});
