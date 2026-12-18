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
  });
});
