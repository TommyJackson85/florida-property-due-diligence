import { describe, expect, it } from "vitest";
import {
  SOURCE_REGISTER,
  sourceRegisterById,
  sourceRegisterPriorityReview,
} from "./source-register";

describe("SOURCE_REGISTER", () => {
  it("lists core Florida screening sources with required fields", () => {
    expect(SOURCE_REGISTER.length).toBeGreaterThanOrEqual(10);
    for (const entry of SOURCE_REGISTER) {
      expect(entry.id).toBeTruthy();
      expect(entry.name).toBeTruthy();
      expect(entry.url).toMatch(/^https?:\/\//);
      expect(entry.codeRefs.length).toBeGreaterThan(0);
      expect(["green", "amber", "red"]).toContain(entry.risk);
      expect(["yes", "no", "unknown"]).toContain(entry.commercialUse);
    }
  });

  it("includes DBPR, Sunbiz, FEMA, and cadastral entries", () => {
    expect(sourceRegisterById("dbpr-condo-csv")?.risk).toBe("red");
    expect(sourceRegisterById("sunbiz-quarterly")?.auth).toBe("public_sftp");
    expect(sourceRegisterById("fema-nfhl")?.accessMethod).toBe("arcgis_rest");
    expect(sourceRegisterById("fdor-cadastral")?.notes.toLowerCase()).toContain(
      "owner",
    );
  });

  it("flags snapshot redistribution for priority review", () => {
    const priority = sourceRegisterPriorityReview();
    expect(priority.some((e) => e.id === "dbpr-condo-csv")).toBe(true);
    expect(priority.some((e) => e.id === "sunbiz-quarterly")).toBe(true);
  });

  it("records that live HTML scraping is avoided on listed feeds", () => {
    expect(SOURCE_REGISTER.every((e) => e.avoidsLiveHtmlScrape)).toBe(true);
  });
});
