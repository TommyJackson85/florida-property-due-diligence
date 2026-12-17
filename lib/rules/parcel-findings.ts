import type { ParcelBuildingFacts } from "@/lib/providers/parcel";
import type { Finding } from "@/lib/types/report";
import { withEvidence } from "@/lib/rules/evidence";

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatSaleDate(year: number, month: number | null): string {
  if (month == null) return String(year);
  return `${String(month).padStart(2, "0")}/${year}`;
}

/**
 * Pure mapper: parcel provider facts → Finding records.
 * Missing statewide fields become unknown or not_found — never "safe".
 */
export function buildParcelFindings(facts: ParcelBuildingFacts): Finding[] {
  const { source, sourceUrl, retrievedAt } = facts;

  const yearBuilt: Finding = facts.yearBuilt != null
    ? {
        key: "year_built",
        label: "Year built",
        category: "structure",
        status: "found",
        value:
          facts.effectiveYearBuilt != null &&
          facts.effectiveYearBuilt !== facts.yearBuilt
            ? `${facts.yearBuilt} (effective ${facts.effectiveYearBuilt})`
            : String(facts.yearBuilt),
        severity: "info",
        source,
        sourceUrl,
        retrievedAt,
      }
    : {
        key: "year_built",
        label: "Year built",
        category: "structure",
        status: "not_found",
        value: null,
        severity: "info",
        source,
        sourceUrl,
        retrievedAt,
      };

  const stories: Finding =
    facts.stories != null && facts.stories > 0
      ? {
          key: "stories",
          label: "Stories",
          category: "structure",
          status: "found",
          value: `${facts.stories} (Florida DOR Statewide Cadastral)`,
          severity: "info",
          source,
          sourceUrl,
          retrievedAt,
        }
      : {
          key: "stories",
          label: "Stories",
          category: "structure",
          status: "unknown",
          value:
            "Not published in Florida DOR Statewide Cadastral — ask seller / building docs",
          severity: "info",
          source,
          sourceUrl,
          retrievedAt,
        };

  let propertyUse: Finding;
  if (!facts.dorUseCode) {
    propertyUse = {
      key: "property_use",
      label: "Property use",
      category: "structure",
      status: "not_found",
      value: null,
      severity: "info",
      source,
      sourceUrl,
      retrievedAt,
    };
  } else if (facts.dorUseLabel != null && facts.isCondo != null) {
    propertyUse = {
      key: "property_use",
      label: "Property use",
      category: "structure",
      status: "found",
      value: `${facts.dorUseLabel} (DOR UC ${facts.dorUseCode})${
        facts.isCondo ? " — condominium" : " — not condominium"
      }`,
      severity: facts.isCondo ? "info" : "watch",
      source,
      sourceUrl,
      retrievedAt,
    };
  } else {
    propertyUse = {
      key: "property_use",
      label: "Property use",
      category: "structure",
      status: "found",
      value: `DOR use code ${facts.dorUseCode} — condo vs non-condo not in local lookup`,
      severity: "watch",
      source,
      sourceUrl,
      retrievedAt,
    };
  }

  const assessedValue: Finding =
    facts.assessedValue != null
      ? {
          key: "assessed_value",
          label: "Assessed value (just value)",
          category: "financial",
          status: "found",
          value: formatMoney(facts.assessedValue),
          severity: "info",
          source,
          sourceUrl,
          retrievedAt,
        }
      : {
          key: "assessed_value",
          label: "Assessed value (just value)",
          category: "financial",
          status: "not_found",
          value: null,
          severity: "info",
          source,
          sourceUrl,
          retrievedAt,
        };

  let lastSale: Finding;
  if (facts.lastSaleYear != null && facts.lastSalePrice != null) {
    lastSale = {
      key: "last_sale",
      label: "Last sale",
      category: "financial",
      status: "found",
      value: `${formatMoney(facts.lastSalePrice)} on ${formatSaleDate(
        facts.lastSaleYear,
        facts.lastSaleMonth,
      )}`,
      severity: "info",
      source,
      sourceUrl,
      retrievedAt,
    };
  } else if (facts.lastSaleYear != null) {
    lastSale = {
      key: "last_sale",
      label: "Last sale",
      category: "financial",
      status: "found",
      value: `Year ${formatSaleDate(facts.lastSaleYear, facts.lastSaleMonth)} (price not in extract)`,
      severity: "info",
      source,
      sourceUrl,
      retrievedAt,
    };
  } else {
    lastSale = {
      key: "last_sale",
      label: "Last sale",
      category: "financial",
      status: "not_found",
      value: null,
      severity: "info",
      source,
      sourceUrl,
      retrievedAt,
    };
  }

  return [yearBuilt, stories, propertyUse, assessedValue, lastSale].map(
    (finding) => {
      if (finding.status === "found") {
        return withEvidence(finding, {
          matchMethod:
            "geocode point to Florida DOR Statewide Cadastral parcel attributes",
          matchConfidence: "high",
        });
      }
      if (finding.status === "not_found") {
        return withEvidence(finding, {
          matchMethod: "attribute absent on matched DOR cadastral parcel",
          matchConfidence: "high",
        });
      }
      return withEvidence(finding, {
        matchMethod: "attribute not published in DOR cadastral extract",
        matchConfidence: "medium",
      });
    },
  );
}

/** Merge parcel findings into a full finding list by key (parcel wins). */
export function mergeParcelFindings(
  base: Finding[],
  parcelFindings: Finding[],
): Finding[] {
  const byKey = new Map(base.map((f) => [f.key, f]));
  for (const finding of parcelFindings) {
    byKey.set(finding.key, finding);
  }
  // Preserve category order from base, then append any new keys.
  const ordered: Finding[] = [];
  const seen = new Set<string>();
  for (const finding of base) {
    const next = byKey.get(finding.key) ?? finding;
    ordered.push(next);
    seen.add(next.key);
  }
  for (const finding of parcelFindings) {
    if (!seen.has(finding.key)) ordered.push(finding);
  }
  return ordered;
}
