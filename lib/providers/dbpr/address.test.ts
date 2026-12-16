import { describe, expect, it } from "vitest";
import {
  nameSimilarity,
  normalizeAddressLine,
  normalizeCityName,
  normalizeCounty,
  normalizeName,
  phasesCompatible,
  streetCoreTokens,
  streetsCompatible,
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

describe("streetCoreTokens / streetsCompatible", () => {
  it("drops trailing city tokens after the street type", () => {
    expect(streetCoreTokens(["SE", "2ND", "ST", "MIAMI"])).toEqual([
      "SE",
      "2ND",
      "ST",
    ]);
  });

  it("rejects different street names that only share ST + city", () => {
    expect(
      streetsCompatible(
        ["SE", "2ND", "ST", "MIAMI"],
        ["NW", "204TH", "ST", "MIAMI"],
      ),
    ).toBe(false);
  });

  it("accepts the same street with matching directional", () => {
    expect(
      streetsCompatible(
        ["SW", "150TH", "AVE", "MIAMI"],
        ["SW", "150TH", "AVE", "MIAMI"],
      ),
    ).toBe(true);
  });
});

describe("normalizeCityName", () => {
  it("collapses Saint / St. / ST variants", () => {
    expect(normalizeCityName("Saint Petersburg")).toBe("ST PETERSBURG");
    expect(normalizeCityName("St. Petersburg")).toBe("ST PETERSBURG");
    expect(normalizeCityName("ST PETERSBURG")).toBe("ST PETERSBURG");
  });
});

describe("phasesCompatible", () => {
  it("requires matching roman or arabic phase tokens", () => {
    expect(
      phasesCompatible(
        ["SHORES", "LONG", "BAYOU", "VI"],
        ["SHORES", "LONG", "BAYOU", "IV"],
      ),
    ).toBe(false);
    expect(
      phasesCompatible(
        ["SHORES", "LONG", "BAYOU", "IV"],
        ["SHORES", "LONG", "BAYOU", "IV"],
      ),
    ).toBe(true);
    expect(
      phasesCompatible(["COURTYARDS"], ["COURTYARDS", "II"]),
    ).toBe(true);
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

  it("rejects roman phase mismatches that would otherwise score high", () => {
    expect(
      nameSimilarity(
        "SHORES OF LONG BAYOU VI CONDO ASSN INC",
        "SHORES OF LONG BAYOU IV CONDO ASSN INC",
      ),
    ).toBe(0);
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

  it("treats ASN and CONDOS like ASSOCIATION / CONDO", () => {
    expect(normalizeName("COURTYARDS OF COLLEGE PARK CONDO ASN INC")).toBe(
      "COURTYARDS OF COLLEGE PARK",
    );
    expect(normalizeName("COURTYARDS OF COLLEGE PARK CONDOS")).toBe(
      "COURTYARDS OF COLLEGE PARK",
    );
  });
});
