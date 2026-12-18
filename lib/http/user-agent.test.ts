import { describe, expect, it } from "vitest";
import { APP_USER_AGENT, appUserAgent } from "./user-agent";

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
});
