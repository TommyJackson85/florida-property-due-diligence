import { describe, expect, it } from "vitest";
import { buildDocumentAssist } from "./assist";

describe("buildDocumentAssist", () => {
  it("always returns unknown items with shared public-record links", () => {
    const result = buildDocumentAssist({
      managingEntityName: "Byron Marina Association, Inc.",
      condoName: "Byron Marina",
    });
    expect(result.status).toBe("unknown");
    expect(result.associationHint).toBe("Byron Marina Association, Inc.");
    expect(result.items.map((item) => item.key)).toEqual([
      "special_assessment",
      "association_dues",
      "master_insurance",
    ]);
    for (const item of result.items) {
      expect(item.guidance).toContain("Byron Marina Association, Inc.");
      expect(item.links.some((link) => link.url.includes("myfloridalicense"))).toBe(
        true,
      );
    }
  });

  it("falls back when association names are missing", () => {
    const result = buildDocumentAssist({});
    expect(result.associationHint).toBeNull();
    expect(result.items[0]?.guidance).toContain("managing entity");
  });
});
