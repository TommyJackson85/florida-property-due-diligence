import { describe, expect, it } from "vitest";
import type { SirsLookupResult } from "@/lib/providers/dbpr/sirs";
import {
  DBPR_SIRS_SOURCE,
  DBPR_SIRS_SOURCE_URL,
} from "@/lib/providers/dbpr/sirs";
import { resolveStories, storiesNeedsExactCount } from "./stories";

const retrievedAt = "2026-01-01T00:00:00.000Z";
const parcelSource = "Florida DOR Statewide Cadastral";
const parcelSourceUrl = "https://example.test/cadastral";

function sirsResult(
  overrides: Partial<SirsLookupResult> & {
    floors?: number | null;
  } = {},
): SirsLookupResult {
  const { floors = null, ...rest } = overrides;
  return {
    status: "found",
    match: {
      projectNumber: "PR1G025754",
      associationName: "EXAMPLE ASSN",
      projectName: null,
      city: "Miami Beach",
      county: "Miami-Dade",
      completedDate: null,
      listPeriod: "pre_july_2025",
      floors,
      constructionYear: null,
    },
    matchedBy: "project_number",
    ambiguous: false,
    snapshotLoaded: true,
    snapshotAsOf: retrievedAt,
    source: DBPR_SIRS_SOURCE,
    sourceUrl: DBPR_SIRS_SOURCE_URL,
    retrievedAt,
    ...rest,
  };
}

describe("resolveStories", () => {
  it("uses parcel stories when the cadastral field is present", () => {
    const resolved = resolveStories({
      parcelStories: 2,
      parcelSource,
      parcelSourceUrl,
      retrievedAt,
      sirs: sirsResult({ floors: 40 }),
    });
    expect(resolved.floors).toBe(2);
    expect(resolved.storiesAtLeastThree).toBe(false);
    expect(resolved.finding.status).toBe("found");
    expect(resolved.finding.value).toMatch(/2/);
    expect(resolved.finding.source).toBe(parcelSource);
  });

  it("uses exact SIRS floors when submitted on the list row", () => {
    const resolved = resolveStories({
      parcelStories: null,
      parcelSource,
      parcelSourceUrl,
      retrievedAt,
      sirs: sirsResult({ floors: 37 }),
    });
    expect(resolved.floors).toBe(37);
    expect(resolved.storiesAtLeastThree).toBe(true);
    expect(resolved.finding.status).toBe("found");
    expect(resolved.finding.value).toMatch(/37 floors/);
    expect(resolved.finding.source).toBe(DBPR_SIRS_SOURCE);
    expect(storiesNeedsExactCount(resolved.finding)).toBe(false);
  });

  it("infers ≥3 stories when SIRS is found without a floors value", () => {
    const resolved = resolveStories({
      parcelStories: null,
      parcelSource,
      parcelSourceUrl,
      retrievedAt,
      sirs: sirsResult({ floors: null }),
    });
    expect(resolved.floors).toBeNull();
    expect(resolved.storiesAtLeastThree).toBe(true);
    expect(resolved.finding.status).toBe("found");
    expect(resolved.finding.value?.toLowerCase()).toMatch(/at least 3/);
    expect(resolved.finding.value?.toLowerCase()).toMatch(/inferred/);
    expect(storiesNeedsExactCount(resolved.finding)).toBe(true);
  });

  it("stays unknown when SIRS is not found", () => {
    const resolved = resolveStories({
      parcelStories: null,
      parcelSource,
      parcelSourceUrl,
      retrievedAt,
      sirs: sirsResult({ status: "not_found", match: null }),
    });
    expect(resolved.storiesAtLeastThree).toBeNull();
    expect(resolved.finding.status).toBe("unknown");
    expect(resolved.finding.value?.toLowerCase()).toMatch(/not published/);
    expect(storiesNeedsExactCount(resolved.finding)).toBe(true);
  });
});
