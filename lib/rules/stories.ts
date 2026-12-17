/**
 * Resolve habitable story count for screening from public extracts.
 *
 * Florida DOR Statewide Cadastral does not publish stories. When a project
 * appears on the DBPR SIRS list, §718.112 SIRS applies to buildings three or
 * more habitable stories — so a found filing is treated as ≥3 (exact count
 * still requested when not submitted on the list row).
 */

import type { SirsLookupResult } from "@/lib/providers/dbpr/sirs";
import {
  DBPR_SIRS_SOURCE,
  DBPR_SIRS_SOURCE_URL,
} from "@/lib/providers/dbpr/sirs";
import type { Finding } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";

export type StoriesResolution = {
  finding: Finding;
  /** true/false when known or inferred; null when still unknown. */
  storiesAtLeastThree: boolean | null;
  /** Exact floor count when published on the SIRS row. */
  floors: number | null;
};

function cadastralUnknownStories(input: {
  source: string;
  sourceUrl: string;
  retrievedAt: string;
}): Finding {
  return withEvidence(
    {
      key: "stories",
      label: "Stories",
      category: "structure",
      status: "unknown",
      value:
        "Not published in Florida DOR Statewide Cadastral — ask seller / building docs",
      severity: "info",
      source: input.source,
      sourceUrl: input.sourceUrl,
      retrievedAt: input.retrievedAt,
    },
    {
      matchMethod: "stories not published in DOR cadastral extract",
      matchConfidence: "medium",
    },
  );
}

/**
 * Pure resolver: parcel story count (usually null) + SIRS match → Finding
 * and milestone gate.
 */
export function resolveStories(input: {
  parcelStories: number | null;
  parcelSource: string;
  parcelSourceUrl: string;
  retrievedAt: string;
  sirs: SirsLookupResult | null;
}): StoriesResolution {
  const {
    parcelStories,
    parcelSource,
    parcelSourceUrl,
    retrievedAt,
    sirs,
  } = input;

  if (parcelStories != null && parcelStories > 0) {
    return {
      floors: parcelStories,
      storiesAtLeastThree: parcelStories >= 3,
      finding: withEvidence(
        {
          key: "stories",
          label: "Stories",
          category: "structure",
          status: "found",
          value: `${parcelStories} (Florida DOR Statewide Cadastral)`,
          severity: "info",
          source: parcelSource,
          sourceUrl: parcelSourceUrl,
          retrievedAt,
        },
        {
          matchMethod:
            "geocode point to Florida DOR Statewide Cadastral story count",
          matchConfidence: "high",
        },
      ),
    };
  }

  const floors =
    sirs?.status === "found" &&
    sirs.match?.floors != null &&
    Number.isFinite(sirs.match.floors) &&
    sirs.match.floors > 0
      ? Math.trunc(sirs.match.floors)
      : null;

  if (floors != null) {
    return {
      floors,
      storiesAtLeastThree: floors >= 3,
      finding: withEvidence(
        {
          key: "stories",
          label: "Stories",
          category: "structure",
          status: "found",
          value: `${floors} floors (DBPR SIRS as submitted)`,
          severity: "info",
          source: DBPR_SIRS_SOURCE,
          sourceUrl: DBPR_SIRS_SOURCE_URL,
          retrievedAt: sirs?.retrievedAt ?? retrievedAt,
        },
        {
          matchMethod: "floors field on matched DBPR SIRS list row",
          matchConfidence: "high",
        },
      ),
    };
  }

  if (sirs?.status === "found" && sirs.match) {
    return {
      floors: null,
      storiesAtLeastThree: true,
      finding: withEvidence(
        {
          key: "stories",
          label: "Stories",
          category: "structure",
          status: "found",
          value:
            "At least 3 habitable stories (inferred — association appears on the DBPR SIRS list; SIRS under §718.112 applies to buildings three or more habitable stories). Exact count not in the public extract — confirm in building docs",
          severity: "info",
          source: DBPR_SIRS_SOURCE,
          sourceUrl: DBPR_SIRS_SOURCE_URL,
          retrievedAt: sirs.retrievedAt,
        },
        {
          matchMethod:
            "inferred at least 3 stories from SIRS filing presence (exact floors not submitted)",
          matchConfidence: "medium",
        },
      ),
    };
  }

  return {
    floors: null,
    storiesAtLeastThree: null,
    finding: cadastralUnknownStories({
      source: parcelSource,
      sourceUrl: parcelSourceUrl,
      retrievedAt,
    }),
  };
}

/** True when the stories finding still needs an exact count from the seller. */
export function storiesNeedsExactCount(finding: Finding | null | undefined): boolean {
  if (!finding) return true;
  if (finding.status !== "found") return true;
  const value = finding.value?.toLowerCase() ?? "";
  return value.includes("exact count") || value.includes("inferred");
}
