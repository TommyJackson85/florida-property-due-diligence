import { describe, expect, it } from "vitest";
import {
  buildLitigationAssist,
  pickLitigationSearchParty,
  resolveCountyPortal,
} from "./assist";

describe("resolveCountyPortal", () => {
  it("maps Miami-Dade aliases to the OCS portal", () => {
    const portal = resolveCountyPortal("Miami-Dade");
    expect(portal?.key).toBe("DADE");
    expect(portal?.clerkSearchUrl).toContain("miamidadeclerk.gov");
  });

  it("returns null for an unknown county", () => {
    expect(resolveCountyPortal("Some Fake County")).toBeNull();
  });
});

describe("pickLitigationSearchParty", () => {
  it("prefers managing entity over condo name", () => {
    expect(
      pickLitigationSearchParty({
        managingEntityName: "BYRON MARINA ASSN INC",
        condoName: "BYRON MARINA, A CONDO",
      }),
    ).toBe("BYRON MARINA ASSN INC");
  });
});

describe("buildLitigationAssist", () => {
  it("builds Miami-Dade assist links with search party", () => {
    const result = buildLitigationAssist({
      county: "Dade",
      managingEntityName: "MURANO GRANDE AT PORTOFINO CONDO ASSOC.,INC.",
    });
    expect(result.status).toBe("unknown");
    expect(result.searchParty).toContain("MURANO GRANDE");
    expect(result.countyLabel).toBe("Miami-Dade");
    expect(result.sourceUrl).toContain("miamidadeclerk.gov");
    expect(result.links.length).toBeGreaterThanOrEqual(2);
    expect(result.guidance.toLowerCase()).toContain("not auto-queried");
    expect(result.guidance).toContain("MURANO GRANDE");
  });

  it("still returns statewide links when county is missing", () => {
    const result = buildLitigationAssist({
      managingEntityName: "EXAMPLE ASSN INC",
    });
    expect(result.links.some((l) => l.url.includes("flcourts.gov"))).toBe(
      true,
    );
    expect(result.links.some((l) => l.url.includes("civitekflorida.com"))).toBe(
      true,
    );
  });
});
