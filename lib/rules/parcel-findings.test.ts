import { describe, expect, it } from "vitest";
import type { ParcelBuildingFacts } from "@/lib/providers/parcel";
import {
  buildParcelFindings,
  mergeParcelFindings,
} from "./parcel-findings";
import { buildSkeletonFindings } from "./placeholders";

function facts(
  overrides: Partial<ParcelBuildingFacts> = {},
): ParcelBuildingFacts {
  return {
    parcelId: "TEST",
    physicalAddress: "100 SE 2 ST",
    city: "Miami",
    county: "Miami-Dade",
    yearBuilt: 1981,
    effectiveYearBuilt: 1981,
    stories: null,
    dorUseCode: "004",
    dorUseLabel: "Condominium",
    isCondo: true,
    assessedValue: 1_000_000,
    lastSalePrice: 500_000,
    lastSaleYear: 2020,
    lastSaleMonth: 6,
    landSqFt: 10_000,
    source: "Florida DOR Statewide Cadastral",
    sourceUrl:
      "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer",
    retrievedAt: "2026-12-14T12:00:00.000Z",
    ...overrides,
  };
}

describe("buildParcelFindings", () => {
  it("maps found year built, use, assessed value, and sale", () => {
    const findings = buildParcelFindings(facts());
    const byKey = Object.fromEntries(findings.map((f) => [f.key, f]));

    expect(byKey.year_built?.status).toBe("found");
    expect(byKey.year_built?.value).toBe("1981");
    expect(byKey.property_use?.status).toBe("found");
    expect(byKey.property_use?.value?.toLowerCase()).toMatch(/condominium/);
    expect(byKey.assessed_value?.status).toBe("found");
    expect(byKey.last_sale?.status).toBe("found");
    expect(byKey.last_sale?.value).toMatch(/2020/);
  });

  it("marks stories unknown because statewide cadastral has no story count", () => {
    const stories = buildParcelFindings(facts()).find((f) => f.key === "stories");
    expect(stories?.status).toBe("unknown");
    expect(stories?.value?.toLowerCase()).toMatch(/not published/);
  });

  it("marks stories found when the cadastral facts include a count", () => {
    const stories = buildParcelFindings(facts({ stories: 12 })).find(
      (f) => f.key === "stories",
    );
    expect(stories?.status).toBe("found");
    expect(stories?.value).toMatch(/12/);
  });

  it("uses not_found when year built and sale are absent from the extract", () => {
    const findings = buildParcelFindings(
      facts({
        yearBuilt: null,
        effectiveYearBuilt: null,
        assessedValue: null,
        lastSalePrice: null,
        lastSaleYear: null,
        lastSaleMonth: null,
        dorUseCode: null,
        dorUseLabel: null,
        isCondo: null,
      }),
    );
    const byKey = Object.fromEntries(findings.map((f) => [f.key, f]));

    expect(byKey.year_built?.status).toBe("not_found");
    expect(byKey.assessed_value?.status).toBe("not_found");
    expect(byKey.last_sale?.status).toBe("not_found");
    expect(byKey.property_use?.status).toBe("not_found");
    expect(byKey.stories?.status).toBe("unknown");
  });

  it("flags unmapped use codes without inventing condo status", () => {
    const use = buildParcelFindings(
      facts({
        dorUseCode: "999",
        dorUseLabel: null,
        isCondo: null,
      }),
    ).find((f) => f.key === "property_use");

    expect(use?.status).toBe("found");
    expect(use?.value).toMatch(/999/);
    expect(use?.value?.toLowerCase()).toMatch(/not in local lookup/);
    expect(use?.severity).toBe("watch");
  });

  it("never treats missing sale data as OK or safe", () => {
    const sale = buildParcelFindings(
      facts({ lastSalePrice: null, lastSaleYear: null, lastSaleMonth: null }),
    ).find((f) => f.key === "last_sale");

    expect(sale?.status).toBe("not_found");
    expect(String(sale?.value ?? "").toLowerCase()).not.toMatch(/\b(ok|safe)\b/);
  });
});

describe("mergeParcelFindings", () => {
  it("replaces skeleton keys with parcel findings", () => {
    const base = buildSkeletonFindings("1970-01-01T00:00:00.000Z");
    const parcel = buildParcelFindings(facts());
    const merged = mergeParcelFindings(base, parcel);
    const year = merged.find((f) => f.key === "year_built");

    expect(year?.status).toBe("found");
    expect(year?.value).toBe("1981");
    expect(merged.find((f) => f.key === "milestone_inspection")?.status).toBe(
      "unknown",
    );
  });
});
