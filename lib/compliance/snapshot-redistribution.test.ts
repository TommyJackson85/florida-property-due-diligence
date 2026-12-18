import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SNAPSHOT_REDISTRIBUTION_NOTICE_PATH,
  snapshotRedistributionEntries,
  snapshotRedistributionUncleared,
} from "./snapshot-redistribution";

describe("snapshot redistribution", () => {
  it("lists DBPR condo, SIRS, and Sunbiz raw snapshot trees", () => {
    const entries = snapshotRedistributionEntries();
    const ids = entries.map((e) => e.sourceId).sort();
    expect(ids).toEqual(["dbpr-condo-csv", "dbpr-sirs", "sunbiz-quarterly"]);
    for (const entry of entries) {
      expect(entry.dataPaths.length).toBeGreaterThan(0);
      expect(entry.commercialUse).toBe("unknown");
    }
  });

  it("keeps redistribution uncleared until counsel sets commercialUse", () => {
    expect(snapshotRedistributionUncleared()).toBe(true);
  });

  it("ships data/NOTICE.md at the documented path", () => {
    const abs = resolve(process.cwd(), SNAPSHOT_REDISTRIBUTION_NOTICE_PATH);
    expect(existsSync(abs)).toBe(true);
  });

  it("does not commit SIRS intermediate raw CSV exports", () => {
    const sirsDir = resolve(process.cwd(), "data/dbpr/sirs");
    expect(existsSync(resolve(sirsDir, "pre_july_2025.raw.csv"))).toBe(false);
    expect(existsSync(resolve(sirsDir, "july_2025_onward.raw.csv"))).toBe(
      false,
    );
    expect(existsSync(resolve(sirsDir, "pre_july_2025.json"))).toBe(true);
    expect(existsSync(resolve(sirsDir, "july_2025_onward.json"))).toBe(true);
  });
});
