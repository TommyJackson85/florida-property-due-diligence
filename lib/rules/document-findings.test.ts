import { describe, expect, it } from "vitest";
import {
  DOCUMENT_ASSIST_SOURCE,
  DOCUMENT_ASSIST_SOURCE_URL,
  type DocumentAssistResult,
} from "@/lib/providers/documents/assist";
import { buildSkeletonFindings } from "@/lib/rules/placeholders";
import {
  buildDocumentAssistFindings,
  mergeDocumentAssistFindings,
} from "./document-findings";

const assist: DocumentAssistResult = {
  status: "unknown",
  associationHint: "Test Assoc",
  items: [
    {
      key: "special_assessment",
      label: "Special assessments",
      guidance: "Ask for assessment history",
      links: [{ label: "DBPR", url: DOCUMENT_ASSIST_SOURCE_URL }],
    },
    {
      key: "association_dues",
      label: "Current association dues",
      guidance: "Ask for dues ledger",
      links: [{ label: "DBPR", url: DOCUMENT_ASSIST_SOURCE_URL }],
    },
    {
      key: "master_insurance",
      label: "Master insurance policy",
      guidance: "Ask for master policy",
      links: [{ label: "DBPR", url: DOCUMENT_ASSIST_SOURCE_URL }],
    },
  ],
  source: DOCUMENT_ASSIST_SOURCE,
  sourceUrl: DOCUMENT_ASSIST_SOURCE_URL,
  retrievedAt: "2026-12-17T12:00:00.000Z",
};

describe("document assist findings", () => {
  it("maps each topic to an unknown finding with links", () => {
    const findings = buildDocumentAssistFindings(assist);
    expect(findings).toHaveLength(3);
    expect(findings.every((f) => f.status === "unknown")).toBe(true);
    expect(findings.every((f) => f.source !== "Not yet queried")).toBe(true);
    expect(findings.find((f) => f.key === "master_insurance")?.category).toBe(
      "insurance",
    );
    expect(findings[0]?.links?.[0]?.url).toBe(DOCUMENT_ASSIST_SOURCE_URL);
  });

  it("replaces skeleton placeholders by key", () => {
    const merged = mergeDocumentAssistFindings(
      buildSkeletonFindings("2026-12-17T00:00:00.000Z"),
      buildDocumentAssistFindings(assist),
    );
    const special = merged.find((f) => f.key === "special_assessment");
    expect(special?.value).toBe("Ask for assessment history");
    expect(special?.source).toBe(DOCUMENT_ASSIST_SOURCE);
  });
});
