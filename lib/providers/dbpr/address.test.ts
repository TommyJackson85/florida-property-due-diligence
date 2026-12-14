import { describe, expect, it } from "vitest";
import {
  nameSimilarity,
  normalizeAddressLine,
  normalizeCounty,
  normalizeName,
  tokenOverlapScore,
} from "./address";

describe("normalizeCounty", () => {
  it("maps Miami-Dade to Dade", () => {
    expect(normalizeCounty("Miami-Dade")).toBe("DADE");
    expect(normalizeCounty("Miami-Dade County")).toBe("DADE");
    expect(normalizeCounty("Dade")).toBe("DADE");
  });
});

describe("normalizeAddressLine", () => {
  it("extracts house number and normalizes street tokens", () => {
    const parsed = normalizeAddressLine(
      "40 Alton Road, Miami Beach, FL 33139",
    );
    expect(parsed.houseNumber).toBe("40");
    expect(parsed.tokens).toContain("ALTON");
    expect(parsed.tokens).toContain("RD");
    expect(parsed.tokens).not.toContain("FL");
  });
});

describe("nameSimilarity", () => {
  it("scores overlapping condo names highly", () => {
    expect(
      nameSimilarity(
        "MURANO GRANDE AT PORTOFINO, A CONDO",
        "MURANO GRANDE AT PORTOFINO CONDOMINIUM ASSOCIATION INC",
      ),
    ).toBeGreaterThanOrEqual(0.5);
  });

  it("tokenOverlapScore is symmetric for identical sets", () => {
    expect(tokenOverlapScore(["A", "B"], ["B", "A"])).toBe(1);
  });
});

describe("normalizeName", () => {
  it("strips boilerplate association words", () => {
    expect(normalizeName("THE OAKS CONDOMINIUM ASSOCIATION, INC.")).toBe(
      "OAKS",
    );
  });

  it("treats ASSN and ASSOC like ASSOCIATION", () => {
    expect(normalizeName("BYRON MARINA ASSN INC")).toBe("BYRON MARINA");
    expect(
      normalizeName("MURANO GRANDE AT PORTOFINO CONDO ASSOC.,INC."),
    ).toBe("MURANO GRANDE AT PORTOFINO");
    expect(
      normalizeName(
        "MURANO GRANDE AT PORTOFINO CONDOMINIUM ASSOCIATION, INC.",
      ),
    ).toBe("MURANO GRANDE AT PORTOFINO");
  });
});
