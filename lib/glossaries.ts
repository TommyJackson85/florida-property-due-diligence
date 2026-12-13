/** Plain-language notes for common FEMA flood zone letters. */
export function floodZoneNote(zone: string): string | null {
  const normalized = zone.trim().toUpperCase();
  if (!normalized) return null;

  if (normalized === "X" || normalized === "AREA X") {
    return "Zone X is outside the high-risk Special Flood Hazard Area on the mapped floodplain (still not a guarantee of no flooding).";
  }
  if (normalized.startsWith("AE") || normalized === "A") {
    return "A / AE zones are high-risk riverine or coastal floodplains where flood insurance is often required for federally backed loans.";
  }
  if (normalized.startsWith("VE") || normalized === "V") {
    return "V / VE zones are coastal high-hazard areas with wave action risk in addition to inundation.";
  }
  if (normalized.startsWith("AO") || normalized.startsWith("AH")) {
    return "AO / AH zones are high-risk areas with shallow flooding or ponding characteristics.";
  }
  if (normalized.includes("0.2") || normalized.includes("SHADED")) {
    return "0.2% annual-chance (shaded X) areas have moderate flood risk on the map — lower than SFHA but not zero.";
  }
  return "Flood zone letters come from FEMA NFHL mapping; confirm with a surveyor or floodplain administrator for site-specific decisions.";
}

/** Plain-language note for SLOSH MOM surge category bands. */
export function surgeCategoryNote(category: string | null | undefined): string | null {
  if (!category) return null;
  const normalized = category.trim().toUpperCase();
  if (/^[1-5]$/.test(normalized)) {
    if (normalized === "1") {
      return "Category 1 is the most frequently inundated SLOSH MOM band — modeled to flood in weaker hurricanes as well as stronger ones.";
    }
    if (normalized === "5") {
      return "Category 5 is the least frequently inundated band — modeled to flood mainly in the strongest storms.";
    }
    return `Category ${normalized} is a mid-to-higher SLOSH MOM band: lower numbers generally mean more frequent modeled inundation.`;
  }
  if (normalized === "T") {
    return "This special/tropical surge band is part of the FDEM/RPC SLOSH MOM mapping; treat it as coastal surge exposure context.";
  }
  return null;
}

/** Plain-language note for FLUCCS Level 1 codes. */
export function fluccsLevel1Note(code: string | null | undefined): string | null {
  if (!code) return null;
  const normalized = code.trim();
  const map: Record<string, string> = {
    "1000": "Urban and built-up: developed land such as residential, commercial, industrial, or institutional uses.",
    "2000": "Agriculture: cropland, pasture, orchards, or other farming uses.",
    "3000": "Rangeland: open herbaceous or scrub lands often used for grazing.",
    "4000": "Upland forests: tree-dominated upland cover.",
    "5000": "Water: open water bodies and related features.",
    "6000": "Wetlands: vegetated wetland cover classes (distinct from NWI regulatory mapping).",
    "7000": "Barren land: sparsely vegetated or disturbed surfaces.",
    "8000": "Transportation / utilities / communications corridors and facilities.",
  };
  return (
    map[normalized] ??
    "FLUCCS codes classify mapped land use / land cover statewide; they are not municipal zoning entitlements."
  );
}
