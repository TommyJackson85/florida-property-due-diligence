import { describe, expect, it } from "vitest";
import {
  buildComplianceNotes,
  complianceNoteDetails,
} from "./compliance-notes";

describe("buildComplianceNotes", () => {
  it("flags uncleared snapshot redistribution and Leaflet-only map", () => {
    const notes = buildComplianceNotes();
    const ids = notes.map((n) => n.id);
    expect(ids).toContain("snapshot_redistribution_uncleared");
    expect(ids).toContain("no_react_leaflet");
    expect(complianceNoteDetails(notes).every((d) => d.length > 0)).toBe(true);
  });

  it("surfaces do-not-merge and needs_counsel open items", () => {
    const notes = buildComplianceNotes();
    const ids = notes.map((n) => n.id);
    expect(ids).toContain("open_dbpr-cloudflare-browser-ua-spoof");
    expect(ids).toContain("open_needs_counsel");
    expect(
      notes.some(
        (n) => n.id.startsWith("open_") && n.detail.includes("PR #98"),
      ),
    ).toBe(true);
    expect(
      notes.find((n) => n.id === "open_needs_counsel")?.detail,
    ).toMatch(/counsel review/);
  });
});
