/**
 * Source compliance register for Florida public-record feeds used by this app.
 *
 * Technical inventory only — not legal advice. `commercialUse` / `termsUrl`
 * fields are what the repo currently records; counsel must verify each source
 * before charging customers.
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
  | "tiles_rendered"
  | "links_only";

export type SourceRiskBand = "green" | "amber" | "red";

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
  termsUrl: string | null;
  commercialUse: CommercialUseStatus;
  redistribution: RedistributionMode;
  risk: SourceRiskBand;
  /** Code / data anchors for auditors. */
  codeRefs: string[];
  notes: string;
};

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
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "raw_snapshot_in_repo",
    risk: "red",
    codeRefs: [
      "data/NOTICE.md",
      "data/dbpr/condo/",
      "lib/providers/dbpr/condo-registry.ts",
      "scripts/refresh-dbpr-condo-snapshots.mjs",
    ],
    notes:
      "Committed CSVs under data/dbpr/condo — see data/NOTICE.md (redistribution uncleared). Refresh uses identifying UA only; manual browser download if Cloudflare blocks automation. Do not spoof browser headers.",
  },
  {
    id: "dbpr-sirs",
    name: "Florida DBPR SIRS reporting lists (Qlik exports)",
    url: "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/condominiums-and-cooperatives-sirs-reporting/",
    accessMethod: "local_snapshot",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "raw_snapshot_in_repo",
    risk: "amber",
    codeRefs: [
      "data/NOTICE.md",
      "data/dbpr/sirs/",
      "lib/providers/dbpr/sirs.ts",
      "scripts/refresh-dbpr-sirs-snapshot.mjs",
    ],
    notes:
      "Manual Qlik export into data/dbpr/sirs JSON (Cloudflare-gated portal). Intermediate *.raw.csv are gitignored — not committed. Runtime reads local JSON only. Redistribution uncleared — see data/NOTICE.md.",
  },
  {
    id: "sunbiz-quarterly",
    name: "Florida DOS Sunbiz quarterly nonprofit corporate data",
    url: "https://dos.fl.gov/sunbiz/other-services/data-downloads/",
    accessMethod: "official_download",
    auth: "public_sftp",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "raw_snapshot_in_repo",
    risk: "amber",
    codeRefs: [
      "data/NOTICE.md",
      "data/sunbiz/",
      "lib/providers/sunbiz/standing.ts",
      "scripts/refresh-sunbiz-standing.py",
    ],
    notes:
      "SFTP npcordata.zip filtered to DBPR-related entity names; officers omitted. Prefer SUNBIZ_SFTP_USER/PASS env. Live search.sunbiz.org HTML is not scraped. Redistribution uncleared — see data/NOTICE.md.",
  },
  {
    id: "fema-nfhl",
    name: "FEMA National Flood Hazard Layer",
    url: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/fema.ts", "lib/providers/flood.ts"],
    notes: "Point-in-polygon flood zone. Attribution / non-endorsement via report disclaimer.",
  },
  {
    id: "openfema-csb",
    name: "OpenFEMA NFIP Community Status Book",
    url: "https://www.fema.gov/api/open/v1/NfipCommunityStatusBook",
    accessMethod: "documented_api",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/providers/flood.ts"],
    notes: "Soft-fail community participation / CRS context.",
  },
  {
    id: "fdem-evac",
    name: "FDEM / Know Your Zone evacuation zones",
    url: "https://www.floridadisaster.org/knowyourzone/",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/evac.ts", "lib/rules/evac-findings.ts"],
    notes: "FeatureServer Evacuation_Zones_20230608.",
  },
  {
    id: "fdem-surge",
    name: "FDEM / RPC storm surge zones",
    url: "https://services.arcgis.com/3wFbqsFPLeKqOlIK/ArcGIS/rest/services/Storm_Surge_Zones_FeatureLayer/FeatureServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/surge.ts"],
    notes: "SLOSH MOM category bands.",
  },
  {
    id: "fgdl-wind",
    name: "FGDL / ASCE 7-22 Cat II wind contours",
    url: "https://services1.arcgis.com/ZWOoUZbtaYePLlPw/arcgis/rest/services/windzones_cat2_asce7_22_jun21/FeatureServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/wind.ts", "lib/rules/wind-findings.ts"],
    notes: "Wind design mph + HVHZ helpers.",
  },
  {
    id: "fdor-cadastral",
    name: "Florida DOR statewide cadastral",
    url: "https://services9.arcgis.com/Gh9awoU677aKree0/arcgis/rest/services/Florida_Statewide_Cadastral/FeatureServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/providers/parcel.ts", "lib/parcel.ts"],
    notes:
      "Screening path omits owner names. GIS parcel client also omits OWN_NAME from queries.",
  },
  {
    id: "fdep-opendata",
    name: "FDEP ArcGIS Open Data layers (cleanup, tanks, CCCL, land use, etc.)",
    url: "https://ca.dep.state.fl.us/arcgis/rest/services/OpenData",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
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
  },
  {
    id: "usfws-nwi",
    name: "USFWS National Wetlands Inventory",
    url: "https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/wetlands.ts"],
    notes: "PIP + nearby wetlands.",
  },
  {
    id: "noaa-slr-uf",
    name: "NOAA sea level rise rasters (UF GeoPlan / FGDL)",
    url: "https://taurus.at.geoplan.ufl.edu/arcgis/rest/services/SLR",
    accessMethod: "arcgis_rest",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/slr.ts"],
    notes: "MapServer identify for selected inundation depths.",
  },
  {
    id: "census-geocoder",
    name: "US Census Bureau Geocoder",
    url: "https://geocoding.geo.census.gov/geocoder/",
    accessMethod: "documented_api",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/geocode.ts", "lib/report/geocode-match.ts"],
    notes: "Matched address shown on report; share links encode address query only.",
  },
  {
    id: "esri-world-street-map",
    name: "Esri World Street Map tiles / export",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer",
    accessMethod: "map_tiles",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: "https://www.esri.com/",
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
  },
  {
    id: "litigation-assist",
    name: "County clerk / Florida Courts / Civitek (manual assist)",
    url: "https://www.flcourts.gov/",
    accessMethod: "link_assist_only",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "links_only",
    risk: "green",
    codeRefs: ["lib/providers/litigation/assist.ts"],
    notes: "No docket scraping; curated search landing links only.",
  },
  {
    id: "document-assist",
    name: "Document-request assist (DBPR + Ch. 718 cites)",
    url: "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/",
    accessMethod: "link_assist_only",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "links_only",
    risk: "green",
    codeRefs: ["lib/providers/documents/assist.ts"],
    notes: "Checklist assist links only — no portal scraping.",
  },
  {
    id: "milestone-statute",
    name: "Fla. Stat. §553.899 (milestone citation)",
    url: "https://www.flsenate.gov/Laws/Statutes/2026/0553.899",
    accessMethod: "citation_only",
    auth: "none",
    avoidsLiveHtmlScrape: true,
    termsUrl: null,
    commercialUse: "unknown",
    redistribution: "derived_findings",
    risk: "amber",
    codeRefs: ["lib/rules/milestone.ts"],
    notes: "Estimate-only finding; CO not verified.",
  },
] as const;

export function sourceRegisterById(
  id: string,
): SourceRegisterEntry | undefined {
  return SOURCE_REGISTER.find((entry) => entry.id === id);
}

/** Entries counsel should review first (red / amber with redistribution). */
export function sourceRegisterPriorityReview(): SourceRegisterEntry[] {
  return SOURCE_REGISTER.filter(
    (entry) =>
      entry.risk === "red" ||
      entry.redistribution === "raw_snapshot_in_repo" ||
      entry.termsUrl == null,
  );
}
