import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_USER_AGENT, appUserAgent } from "./user-agent";
import {
  APP_USER_AGENT as SHARED_APP_USER_AGENT,
  appUserAgent as sharedAppUserAgent,
} from "./user-agent.shared.mjs";

describe("appUserAgent", () => {
  it("identifies the product and points at the repo", () => {
    expect(APP_USER_AGENT).toContain("florida-property-due-diligence/");
    expect(APP_USER_AGENT).toContain("github.com/TommyJackson85/");
    expect(APP_USER_AGENT.toLowerCase()).not.toContain("mozilla");
    expect(APP_USER_AGENT.toLowerCase()).not.toContain("chrome/");
  });

  it("appends an optional purpose tag", () => {
    expect(appUserAgent("geocode")).toBe(`${APP_USER_AGENT} (geocode)`);
    expect(appUserAgent("  nfhl  ")).toBe(`${APP_USER_AGENT} (nfhl)`);
    expect(appUserAgent()).toBe(APP_USER_AGENT);
    expect(appUserAgent("")).toBe(APP_USER_AGENT);
  });

  it("stays in sync with the shared ESM module used by refresh scripts", () => {
    expect(SHARED_APP_USER_AGENT).toBe(APP_USER_AGENT);
    expect(sharedAppUserAgent("snapshot refresh")).toBe(
      appUserAgent("snapshot refresh"),
    );
  });

  it("keeps refresh scripts free of browser User-Agent spoofs", () => {
    const scriptsDir = join(process.cwd(), "scripts");
    const files = readdirSync(scriptsDir).filter((name) =>
      name.endsWith(".mjs"),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const src = readFileSync(join(scriptsDir, name), "utf8").toLowerCase();
      expect(src, name).not.toMatch(/mozilla\/\d/);
      expect(src, name).not.toMatch(/chrome\/\d/);
      expect(src, name).not.toMatch(/applewebkit/);
    }
    const condoRefresh = readFileSync(
      join(scriptsDir, "refresh-dbpr-condo-snapshots.mjs"),
      "utf8",
    );
    expect(condoRefresh).toContain("user-agent.shared.mjs");
    expect(condoRefresh).toContain('appUserAgent("snapshot refresh")');
  });
});
