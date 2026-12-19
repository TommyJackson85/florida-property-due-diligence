import { describe, expect, it } from "vitest";
import type { FloodLookupResult } from "@/lib/providers/flood";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import { buildFloodFinding, mergeFloodFinding } from "./flood-findings";

const retrievedAt = "2026-12-14T12:00:00.000Z";

function base(
  overrides: Partial<FloodLookupResult> = {},
): FloodLookupResult {
  return {
    status: "unknown",
    floodZone: null,
    inSpecialFloodHazardArea: null,
    zoneNote: null,
    community: null,
    communityLookupNote: null,
    source: "FEMA National Flood Hazard Layer",
    sourceUrl: "https://www.fema.gov/flood-maps/national-flood-hazard-layer",
    communitySource: "OpenFEMA NFIP Community Status Book",
    communitySourceUrl:
      "https://www.fema.gov/openfema-data-page/nfip-community-status-book-v1",
    communityEndpoint:
      "https://www.fema.gov/api/open/v1/NfipCommunityStatusBook",
    firmPanelEffectiveDate: "2024-02-19",
    retrievedAt,
    ...overrides,
  };
}

describe("buildFloodFinding", () => {
  it("maps AE SFHA with CRS community context as watch", () => {
    const finding = buildFloodFinding(
      base({
        status: "found",
        floodZone: "AE",
        inSpecialFloodHazardArea: true,
        zoneNote:
          "A / AE zones are high-risk riverine or coastal floodplains where flood insurance is often required for federally backed loans.",
        community: {
          communityIdNumber: "120651",
          communityName: "MIAMI BEACH, CITY OF",
          county: "MIAMI-DADE COUNTY",
          state: "FL",
          participatingInNfip: true,
          classRating: "5",
          sfhaDiscount: "25%",
          nonSfhaDiscount: "10%",
          currentlyEffectiveMapDate: "02/19/27(>)",
          sanction: false,
        },
      }),
    );

    expect(finding.key).toBe("flood_zone");
    expect(finding.status).toBe("found");
    expect(finding.severity).toBe("watch");
    expect(finding.value).toContain("Zone AE");
    expect(finding.value).toContain("SFHA");
    expect(finding.value).toContain("CRS class 5");
    expect(finding.value).toContain("120651");
    expect(finding.source).toContain("OpenFEMA");
    expect(finding.value).toContain(
      "Source: FEMA National Flood Hazard Layer — effective date 2024-02-19",
    );
    expect(finding.retrievedAt).toBe(retrievedAt);
    expect(finding.links?.some((link) => link.url.includes("/api/open/v1/"))).toBe(
      true,
    );
  });

  it("flags VE as red_flag", () => {
    const finding = buildFloodFinding(
      base({
        status: "found",
        floodZone: "VE",
        inSpecialFloodHazardArea: true,
        zoneNote: "V / VE zones are coastal high-hazard areas with wave action risk in addition to inundation.",
      }),
    );
    expect(finding.severity).toBe("red_flag");
  });

  it("keeps Zone X as info when outside SFHA", () => {
    const finding = buildFloodFinding(
      base({
        status: "found",
        floodZone: "X",
        inSpecialFloodHazardArea: false,
        zoneNote:
          "Zone X is outside the high-risk Special Flood Hazard Area on the mapped floodplain (still not a guarantee of no flooding).",
      }),
    );
    expect(finding.severity).toBe("info");
    expect(finding.value?.toLowerCase()).toContain("outside sfha");
  });

  it("stays unknown when NFHL lookup fails", () => {
    const finding = buildFloodFinding(base({ status: "unknown" }));
    expect(finding.status).toBe("unknown");
    expect(finding.value?.toLowerCase()).toContain("could not be confirmed");
  });
});

describe("mergeFloodFinding", () => {
  it("replaces the skeleton flood_zone key", () => {
    const skeleton = buildSkeletonFindings(retrievedAt);
    const flood = buildFloodFinding(
      base({
        status: "found",
        floodZone: "AE",
        inSpecialFloodHazardArea: true,
      }),
    );
    const merged = mergeFloodFinding(skeleton, flood);
    expect(merged.find((f) => f.key === "flood_zone")?.status).toBe("found");
  });
});
