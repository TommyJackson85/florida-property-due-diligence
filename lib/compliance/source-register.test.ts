import { describe, expect, it } from "vitest";
import {
  SOURCE_REGISTER,
  sourceRegisterById,
  sourceRegisterPriorityReview,
  sourceTermsUrlMissing,
  sourceTermsUrls,
} from "./source-register";

const REVIEWED_IDS = [
  "dbpr-condo-csv",
  "dbpr-sirs",
  "sunbiz-quarterly",
  "openfema-csb",
  "census-geocoder",
  "esri-world-street-map",
  "fema-nfhl",
] as const;

const UNREAD_IDS = [
  "fdem-evac",
  "fdem-surge",
  "fdor-cadastral",
  "usfws-nwi",
  "noaa-slr-uf",
  "fdep-opendata",
  "fgdl-wind",
  "litigation-assist",
  "document-assist",
  "milestone-statute",
] as const;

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
      expect(entry.termsNotes.trim().length).toBeGreaterThan(0);
      expect(entry.reviewedOn).toBe("2026-12-19");
      expect(entry.reviewedBy).toBe("AI summary, pending counsel");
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

  it("keeps every commercialUse unknown and marks no source cleared", () => {
    expect(SOURCE_REGISTER.every((e) => e.commercialUse === "unknown")).toBe(
      true,
    );
    expect(SOURCE_REGISTER.some((e) => e.commercialUse === "yes")).toBe(false);
  });

  it("records reviewed terms URLs without treating them as clearance", () => {
    expect(sourceTermsUrls(sourceRegisterById("dbpr-condo-csv")!)).toEqual([
      "https://www2.myfloridalicense.com/public-records-read-medisclaimer/",
    ]);
    expect(sourceTermsUrls(sourceRegisterById("dbpr-sirs")!)).toEqual([
      "https://www2.myfloridalicense.com/public-records-read-medisclaimer/",
    ]);
    expect(sourceRegisterById("sunbiz-quarterly")?.termsUrl).toBe(
      "https://dos.fl.gov/sunbiz/other-services/data-downloads/data-usage-guide/",
    );
    expect(sourceRegisterById("openfema-csb")?.termsUrl).toBe(
      "https://www.fema.gov/about/openfema/terms-conditions",
    );
    expect(sourceRegisterById("census-geocoder")?.termsNotes).toMatch(
      /applicability unconfirmed/i,
    );
    expect(sourceTermsUrls(sourceRegisterById("esri-world-street-map")!)).toEqual(
      [
        "https://doc.arcgis.com/en/arcgis-online/reference/static-maps.htm",
        "https://doc.arcgis.com/en/arcgis-online/reference/access-use-constraints.htm",
      ],
    );
    expect(sourceRegisterById("fema-nfhl")?.termsUrl).toBe(
      "https://www.fema.gov/flood-maps/national-flood-hazard-layer",
    );
    expect(sourceRegisterById("fema-nfhl")?.commercialUse).toBe("unknown");

    for (const id of REVIEWED_IDS) {
      const entry = sourceRegisterById(id);
      expect(entry).toBeTruthy();
      expect(sourceTermsUrlMissing(entry!)).toBe(false);
      expect(entry!.termsNotes).not.toBe("Not yet reviewed");
    }
  });

  it("leaves unread sources with a null terms URL", () => {
    for (const id of UNREAD_IDS) {
      const entry = sourceRegisterById(id);
      expect(entry?.termsUrl).toBeNull();
      expect(entry?.termsNotes).toBe("Not yet reviewed");
      expect(entry?.commercialUse).toBe("unknown");
    }
  });
});
