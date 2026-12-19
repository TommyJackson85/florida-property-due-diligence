/**
 * Source compliance register for Florida public-record feeds used by this app.
 *
 * Technical inventory only — not legal advice. `commercialUse` / `termsUrl`
 * fields are what the repo currently records; counsel must verify each source
 * before charging customers. Recorded terms notes are an AI summary pending
 * counsel — they do not clear commercial use.
 */

export type SourceAccessMethod =
  | "official_download"
  | "documented_api"
  | "arcgis_rest"
  | "local_snapshot"
  | "link_assist_only"
  | "map_tiles"
  | "citation_only";

export type SourceAuth = "none" | "public_sftp" | "unknown";

export type CommercialUseStatus = "yes" | "no" | "unknown";

export type RedistributionMode =
  | "none"
  | "derived_findings"
  | "raw_snapshot_in_repo"
  | "raw_snapshot_local"
  | "tiles_rendered"
  | "links_only";

export type SourceRiskBand = "green" | "amber" | "red";

/** One recorded terms URL, or several when a source has more than one page. */
export type SourceTermsUrl = string | readonly string[] | null;

export type SourceRegisterEntry = {
  id: string;
  name: string;
  /** Primary host or landing URL. */
  url: string;
  accessMethod: SourceAccessMethod;
  auth: SourceAuth;
  /** True when the product path avoids live HTML scraping / captcha portals. */
  avoidsLiveHtmlScrape: boolean;
  /** Terms or licence URL recorded in-repo (null = not recorded). */
  termsUrl: SourceTermsUrl;
  /** Short summary of the recorded terms page(s). Not a licence clearance. */
  termsNotes: string;
  commercialUse: CommercialUseStatus;
  redistribution: RedistributionMode;
  risk: SourceRiskBand;
  /** Code / data anchors for auditors. */
  codeRefs: string[];
  notes: string;
  /** ISO date of the in-repo terms reading. */
  reviewedOn: string;
  /** Who recorded the terms reading. */
  reviewedBy: string;
};

const REVIEWED_ON = "2026-12-19";
const REVIEWED_BY = "AI summary, pending counsel";
const NOT_YET_REVIEWED = "Not yet reviewed";

const DBPR_TERMS_URL =
  "https://www2.myfloridalicense.com/public-records-read-medisclaimer/";
const DBPR_TERMS_NOTES =
  "Free download under Ch. 119; liability disclaimer; silent on commercial use/redistribution.";

/**
 * Canonical register of external sources. Keep in sync when adding providers.
 */
export const SOURCE_REGISTER: readonly SourceRegisterEntry[] = [
  {
    id: "dbpr-condo-csv",
    name: "Florida DBPR condominium regional CSV extracts",
    url: "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/",
    accessMethod: "official_download",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: DBPR_TERMS_URL,
    termsNotes: DBPR_TERMS_NOTES,
    commercialUse: "unknown",
    redistribution: "raw_snapshot_local",
    risk: "red",
    codeRefs: [
      "data/NOTICE.md",
      "data/dbpr/condo/",
      "lib/providers/dbpr/condo-registry.ts",
      "scripts/refresh-dbpr-condo-snapshots.mjs",
    ],
    notes:
      "Local gitignored CSVs under data/dbpr/condo — not committed or publicly served. See data/NOTICE.md (redistribution uncleared). Refresh uses identifying UA only; manual browser download if Cloudflare blocks automation. Do not spoof browser headers. Missing files keep the finding unknown.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "dbpr-sirs",
    name: "Florida DBPR SIRS reporting lists (Qlik exports)",
    url: "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/condominiums-and-cooperatives-sirs-reporting/",
    accessMethod: "local_snapshot",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: DBPR_TERMS_URL,
    termsNotes: DBPR_TERMS_NOTES,
    commercialUse: "unknown",
    redistribution: "raw_snapshot_local",
    risk: "amber",
    codeRefs: [
      "data/NOTICE.md",
      "data/dbpr/sirs/",
      "lib/providers/dbpr/sirs.ts",
      "scripts/refresh-dbpr-sirs-snapshot.mjs",
    ],
    notes:
      "Manual Qlik export into local gitignored data/dbpr/sirs JSON (Cloudflare-gated portal). Intermediate *.raw.csv and the JSON extracts are not committed or publicly served. Runtime reads local JSON only. Missing files keep the finding unknown. Redistribution uncleared — see data/NOTICE.md.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "sunbiz-quarterly",
    name: "Florida DOS Sunbiz quarterly nonprofit corporate data",
    url: "https://dos.fl.gov/sunbiz/other-services/data-downloads/",
    accessMethod: "official_download",
    auth: "public_sftp",
    avoidsLiveHtmlScrape: true,
    termsUrl:
      "https://dos.fl.gov/sunbiz/other-services/data-downloads/data-usage-guide/",
    termsNotes: "As-is; no commercial terms seen.",
    commercialUse: "unknown",
    redistribution: "raw_snapshot_local",
    risk: "amber",
    codeRefs: [
      "data/NOTICE.md",
      "data/sunbiz/",
      "lib/providers/sunbiz/standing.ts",
      "scripts/refresh-sunbiz-standing.py",
    ],
    notes:
      "SFTP npcordata.zip filtered to DBPR-related entity names; officers omitted. Prefer SUNBIZ_SFTP_USER/PASS env. Live search.sunbiz.org HTML is not scraped. Local gitignored entities.json is not committed or publicly served. Missing file keeps the finding unknown. Redistribution uncleared — see data/NOTICE.md.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "fema-nfhl",
    name: "FEMA National Flood Hazard Layer",
    url: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: "https://www.fema.gov/flood-maps/national-flood-hazard-layer",
    termsNotes:
      "NFHL GIS services can be incorporated into websites and GIS applications, and combined with basemaps and other reference data. Not an official flood determination. Page does not explicitly allow commercial use.",
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/fema.ts", "lib/providers/flood.ts"],
    notes:
      "Point-in-polygon flood zone. Notice: Source: FEMA National Flood Hazard Layer plus FIRM panel effective date when returned.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "openfema-csb",
    name: "OpenFEMA NFIP Community Status Book",
    url: "https://www.fema.gov/api/open/v1/NfipCommunityStatusBook",
    accessMethod: "documented_api",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: "https://www.fema.gov/about/openfema/terms-conditions",
    termsNotes:
      "Required notice wording; cite endpoint + access date; no FEMA/DHS logos; statistical research or reporting record; FEMA may require cessation.",
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/providers/flood.ts"],
    notes:
      "Soft-fail community participation / CRS context. Required OpenFEMA notice, endpoint, and access date shown with OpenFEMA data.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "fdem-evac",
    name: "FDEM / Know Your Zone evacuation zones",
    url: "https://www.floridadisaster.org/knowyourzone/",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/evac.ts", "lib/rules/evac-findings.ts"],
    notes: "FeatureServer Evacuation_Zones_20230608.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "fdem-surge",
    name: "FDEM / RPC storm surge zones",
    url: "https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Storm_Surge_Zones_FeatureLayer/FeatureServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/surge.ts"],
    notes: "SLOSH MOM category bands.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "fgdl-wind",
    name: "FGDL / ASCE 7-22 Cat II wind contours",
    url: "https://services1.arcgis.com/ZWOoUZbtaYePLlPw/arcgis/rest/services/windzones_cat2_asce7_22_jun21/FeatureServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/wind.ts", "lib/rules/wind-findings.ts"],
    notes: "Wind design mph + HVHZ helpers.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "fdor-cadastral",
    name: "Florida DOR statewide cadastral",
    url: "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/providers/parcel.ts", "lib/parcel.ts"],
    notes:
      "Screening path omits owner names. GIS parcel client also omits OWN_NAME from queries.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "fdep-opendata",
    name: "FDEP ArcGIS Open Data layers (cleanup, tanks, CCCL, land use, etc.)",
    url: "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: [
      "lib/contamination.ts",
      "lib/tanks.ts",
      "lib/cccl.ts",
      "lib/landuse.ts",
      "lib/conservation.ts",
      "lib/ofw.ts",
      "lib/erp.ts",
      "lib/hazwaste.ts",
      "lib/icr.ts",
      "lib/impaired.ts",
      "lib/uic.ts",
      "lib/wafr.ts",
      "lib/pws.ts",
      "lib/aquatic.ts",
      "lib/septic.ts",
      "lib/bmap.ts",
      "lib/mitigation.ts",
      "lib/nnc.ts",
      "lib/aquifer.ts",
      "lib/arms.ts",
      "lib/clean-marina.ts",
      "lib/sinkhole.ts",
    ],
    notes: "Many MapServers under OpenData; findings cite geodata.dep about pages where used.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "usfws-nwi",
    name: "USFWS National Wetlands Inventory",
    url: "https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/wetlands.ts"],
    notes: "PIP + nearby wetlands.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "noaa-slr-uf",
    name: "NOAA sea level rise rasters (UF GeoPlan / FGDL)",
    url: "https://taurus.at.geoplan.ufl.edu/arcgis/rest/services/SLR",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/slr.ts"],
    notes: "MapServer identify for selected inundation depths.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "census-geocoder",
    name: "US Census Bureau Geocoder",
    url: "https://geocoding.geo.census.gov/geocoder/",
    accessMethod: "documented_api",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: "https://www.census.gov/data/developers/about/terms-of-service.html",
    termsNotes:
      "Recorded page is the Census Data API terms and includes required notice wording. Geocoding Services API docs do not say those Data API terms apply to the geocoder — applicability unconfirmed.",
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/geocode.ts", "lib/report/geocode-match.ts"],
    notes:
      "Matched address shown on report; share links encode address query only. Requested Census notice is shown with geocoder-derived data; Data API terms applicability remains unconfirmed.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "esri-world-street-map",
    name: "Esri World Street Map tiles / export",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer",
    accessMethod: "map_tiles",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: [
      "https://doc.arcgis.com/en/arcgis-online/reference/static-maps.htm",
      "https://doc.arcgis.com/en/arcgis-online/reference/access-use-constraints.htm",
    ],
    termsNotes:
      "Commercial monetisation and resale need Esri permission; free ArcGIS Online content is typically non-commercial.",
    commercialUse: "unknown",
    redistribution: "tiles_rendered",
    risk: "amber",
    codeRefs: [
      "lib/map/tiles.ts",
      "lib/map/static-basemap.ts",
      "app/report/components/ReportMapInner.tsx",
      ".env.example",
    ],
    notes:
      "Leaflet (BSD-2-Clause) tiles + optional PDF basemap export — no react-leaflet (Hippocratic-2.1). Attribution string configurable.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "litigation-assist",
    name: "County clerk / Florida Courts / Civitek (manual assist)",
    url: "https://www.flcourts.gov/",
    accessMethod: "link_assist_only",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "links_only",
    risk: "green",
    codeRefs: ["lib/providers/litigation/assist.ts"],
    notes: "No docket scraping; curated search landing links only.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "document-assist",
    name: "Document-request assist (DBPR + Ch. 718 cites)",
    url: "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/",
    accessMethod: "link_assist_only",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "links_only",
    risk: "green",
    codeRefs: ["lib/providers/documents/assist.ts"],
    notes: "Checklist assist links only — no portal scraping.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
  {
    id: "milestone-statute",
    name: "Fla. Stat. §553.899 (milestone citation)",
    url: "https://www.flsenate.gov/Laws/Statutes/2026/0553.899",
    accessMethod: "citation_only",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    termsNotes: NOT_YET_REVIEWED,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/rules/milestone.ts"],
    notes: "Estimate-only finding; CO not verified.",
    reviewedOn: REVIEWED_ON,
    reviewedBy: REVIEWED_BY,
  },
] as const;

export function sourceRegisterById(
  id: string,
): SourceRegisterEntry | undefined {
  return SOURCE_REGISTER.find((entry) => entry.id === id);
}

/** Recorded terms URLs as a list (empty when none are recorded). */
export function sourceTermsUrls(entry: SourceRegisterEntry): string[] {
  if (entry.termsUrl == null) return [];
  if (typeof entry.termsUrl === "string") {
    return entry.termsUrl.trim() ? [entry.termsUrl] : [];
  }
  return entry.termsUrl.filter((url) => url.trim().length > 0);
}

export function sourceTermsUrlMissing(entry: SourceRegisterEntry): boolean {
  return sourceTermsUrls(entry).length === 0;
}

/** Entries counsel should review first (red / amber with redistribution). */
export function sourceRegisterPriorityReview(): SourceRegisterEntry[] {
  return SOURCE_REGISTER.filter(
    (entry) =>
      entry.risk === "red" ||
      entry.redistribution === "raw_snapshot_in_repo" ||
      entry.redistribution === "raw_snapshot_local" ||
      sourceTermsUrlMissing(entry),
  );
}
