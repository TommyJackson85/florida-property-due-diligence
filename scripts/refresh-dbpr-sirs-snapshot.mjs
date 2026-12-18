#!/usr/bin/env node
/**
 * Document / validate DBPR SIRS JSON snapshots under data/dbpr/sirs.
 *
 * DBPR publishes SIRS lists as Qlik apps (not bulk CSV), behind Cloudflare.
 * Export rows from the public Qlik lists (right-click table → Export data),
 * convert to JSON locally (do **not** commit intermediate *.raw.csv — gitignored),
 * then place:
 *
 *   data/dbpr/sirs/pre_july_2025.json
 *   data/dbpr/sirs/july_2025_onward.json
 *
 * Expected shape:
 * {
 *   "listPeriod": "pre_july_2025" | "july_2025_onward",
 *   "retrievedAt": "ISO-8601",
 *   "rows": [
 *     {
 *       "projectNumber": "PR…"|null,
 *       "associationName": "…",
 *       "city": "…"|null,
 *       "county": "…"|null,
 *       "completedDate": "YYYY-MM-DD"|null,
 *       "floors": number|null,
 *       "constructionYear": number|null
 *     }
 *   ]
 * }
 *
 * Usage: node scripts/refresh-dbpr-sirs-snapshot.mjs
 * (Validates existing files and updates meta.json timestamps.)
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sirsDir = path.join(__dirname, "..", "data", "dbpr", "sirs");

const FILES = [
  { name: "pre_july_2025.json", listPeriod: "pre_july_2025" },
  { name: "july_2025_onward.json", listPeriod: "july_2025_onward" },
];

let total = 0;
const retrievedAts = [];

for (const file of FILES) {
  const p = path.join(sirsDir, file.name);
  if (!existsSync(p)) {
    console.log(`Missing ${file.name}`);
    continue;
  }
  const payload = JSON.parse(readFileSync(p, "utf8"));
  if (payload.listPeriod !== file.listPeriod) {
    console.warn(
      `Warn: ${file.name} listPeriod is ${payload.listPeriod}, expected ${file.listPeriod}`,
    );
  }
  const rows = Array.isArray(payload.rows) ? payload.rows : [];
  total += rows.length;
  if (payload.retrievedAt) retrievedAts.push(payload.retrievedAt);
  console.log(`${file.name}: ${rows.length} rows`);
}

const retrievedAt =
  retrievedAts.sort().at(-1) ??
  (total > 0 ? new Date().toISOString() : null);

writeFileSync(
  path.join(sirsDir, "meta.json"),
  `${JSON.stringify(
    {
      source: "Florida DBPR SIRS Reporting Database",
      sourceUrl:
        "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/condominiums-and-cooperatives-sirs-reporting/",
      retrievedAt,
      rowCount: total,
      note:
        total === 0
          ? "Empty snapshots → SIRS finding stays unknown (never treated as not filed)."
          : "Loaded from local Qlik exports.",
    },
    null,
    2,
  )}\n`,
);

console.log(
  total === 0
    ? "SIRS snapshots empty — screening will report unknown until you add Qlik exports."
    : `SIRS snapshots OK (${total} rows).`,
);
