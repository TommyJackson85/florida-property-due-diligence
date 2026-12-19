import { describe, expect, it } from "vitest";
import { buildComplianceInventoryPayload } from "./inventory-payload";

describe("buildComplianceInventoryPayload", () => {
  it("includes open items, priority sources, and disclaimer", () => {
    const payload = buildComplianceInventoryPayload(
      "2026-12-18T08:00:00.000Z",
    );
    expect(payload.disclaimer.toLowerCase()).toContain("not legal advice");
    expect(payload.generatedAt).toBe("2026-12-18T08:00:00.000Z");
    expect(payload.openItems.length).toBeGreaterThan(0);
    expect(payload.prioritySources.length).toBeGreaterThan(0);
    expect(payload.sourceRegisterCount).toBeGreaterThanOrEqual(
      payload.prioritySources.length,
    );
    expect(payload.runtimeDependencies.some((d) => d.name === "leaflet")).toBe(
      true,
    );
    expect(payload.complianceNotes.length).toBeGreaterThan(0);
    expect(payload.uiPath).toBe("/compliance");
    expect(payload.terms.version).toBeTruthy();
    expect(payload.terms.path).toBe("/terms");
    expect(payload.terms.draftHeading).toBe("DRAFT: pending counsel review");
  });

  it("includes the full source register with terms review fields", () => {
    const payload = buildComplianceInventoryPayload(
      "2026-12-19T00:00:00.000Z",
    );
    expect(payload.sourceRegister.length).toBe(payload.sourceRegisterCount);
    expect(payload.sourceRegister.length).toBeGreaterThan(
      payload.prioritySources.length,
    );
    for (const entry of payload.sourceRegister) {
      expect(entry.commercialUse).toBe("unknown");
      expect(entry.termsNotes.length).toBeGreaterThan(0);
      expect(entry.reviewedOn).toBe("2026-12-19");
      expect(entry.reviewedBy).toBe("AI summary, pending counsel");
    }
    const census = payload.sourceRegister.find(
      (entry) => entry.id === "census-geocoder",
    );
    expect(census?.termsNotes.toLowerCase()).toContain("unconfirmed");
    const unread = payload.sourceRegister.find(
      (entry) => entry.id === "fdem-evac",
    );
    expect(unread?.termsUrl).toBeNull();
    expect(unread?.termsNotes).toBe("Not yet reviewed");
  });
});
