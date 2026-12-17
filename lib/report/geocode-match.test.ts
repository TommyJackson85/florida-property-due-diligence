import { describe, expect, it } from "vitest";
import {
  buildReportGeocode,
  geocodeAddressesDiffer,
  geocodeConfirmationLines,
  normalizeAddressKey,
} from "./geocode-match";

describe("geocode-match", () => {
  it("normalizes punctuation and case for comparison", () => {
    expect(normalizeAddressKey("40 Alton Rd., Miami Beach")).toBe(
      normalizeAddressKey("40 ALTON RD MIAMI BEACH"),
    );
  });

  it("detects when query and match meaningfully differ", () => {
    expect(
      geocodeAddressesDiffer(
        "40 Alton Road Miami Beach FL",
        "40 Alton Rd, Miami Beach, FL, 33139",
      ),
    ).toBe(true);
    expect(
      geocodeAddressesDiffer(
        "40 Alton Rd, Miami Beach, FL",
        "40 Alton Rd, Miami Beach, FL",
      ),
    ).toBe(false);
  });

  it("builds confirmation lines that never claim survey verification", () => {
    const same = buildReportGeocode(
      "40 Alton Rd, Miami Beach, FL",
      "40 Alton Rd, Miami Beach, FL",
    );
    const sameLines = geocodeConfirmationLines(same);
    expect(sameLines.differs).toBe(false);
    expect(sameLines.lines.join(" ").toLowerCase()).toContain("census");
    expect(sameLines.lines.join(" ").toLowerCase()).not.toMatch(/verified|survey clear/);

    const diff = buildReportGeocode(
      "40 Alton Miami Beach",
      "40 Alton Rd, Miami Beach, FL, 33139",
    );
    const diffLines = geocodeConfirmationLines(diff);
    expect(diffLines.differs).toBe(true);
    expect(diffLines.lines.some((l) => /you entered/i.test(l))).toBe(true);
    expect(diffLines.lines.join(" ").toLowerCase()).toContain("confirm");
  });
});
