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
});
