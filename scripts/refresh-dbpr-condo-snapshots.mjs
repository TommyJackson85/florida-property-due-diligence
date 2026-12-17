#!/usr/bin/env node
/**
 * Refresh Florida DBPR condominium regional CSV snapshots into data/dbpr/condo.
 *
 * DBPR documents weekly refreshes. Cloudflare may challenge automated downloads;
 * if a file fails, download it manually from the public-records page and re-run.
 *
 * Usage: node scripts/refresh-dbpr-condo-snapshots.mjs
 */

import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const outDir = path.join(root, "data", "dbpr", "condo");
const manifestPath = path.join(root, "data", "dbpr", "manifest.json");

const FILES = [
  "Condo_MD.csv",
  "condo_PB.csv",
  "Condo_NF.csv",
  "Condo_CW.csv",
  "condo_CE.csv",
];

const BASE =
  "https://www2.myfloridalicense.com/sto/file_download/extracts";

mkdirSync(outDir, { recursive: true });

const retrievedAt = new Date().toISOString();
const filesMeta = [];

for (const name of FILES) {
  const url = `${BASE}/${name}`;
  process.stdout.write(`Fetching ${name}… `);
  // Browser-like headers: bare UA / missing Referer often gets Cloudflare 403.
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/csv,text/plain,*/*",
      Referer:
        "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/",
    },
  });
  if (!res.ok) {
    console.log(`HTTP ${res.status} — leave existing file / download manually`);
    continue;
  }
  const text = await res.text();
  if (!text.includes("Project Number") || text.includes("<!DOCTYPE html")) {
    console.log("blocked or unexpected HTML — leave existing file");
    continue;
  }
  const dest = path.join(outDir, name);
  await pipeline(Readable.from([text]), createWriteStream(dest));
  const rows = text.trim().split(/\r?\n/).length - 1;
  console.log(`ok (${rows} data rows)`);
  filesMeta.push({ name, rowCount: rows, counties: [] });
}

// Rebuild county lists from whatever is on disk.
const finalFiles = [];
for (const name of FILES) {
  const dest = path.join(outDir, name);
  try {
    const raw = readFileSync(dest, "utf8");
    if (!raw.includes("Project Number")) continue;
    const lines = raw.trim().split(/\r?\n/);
    const header = lines[0];
    const countyIdx = header
      .split(",")
      .map((h) => h.replace(/"/g, "").trim())
      .indexOf("County");
    const counties = new Set();
    for (let i = 1; i < lines.length; i++) {
      const cols = [];
      let cur = "";
      let q = false;
      const line = lines[i];
      for (let j = 0; j < line.length; j++) {
        const ch = line[j];
        if (q) {
          if (ch === '"') {
            if (line[j + 1] === '"') {
              cur += '"';
              j++;
            } else q = false;
          } else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === ",") {
          cols.push(cur);
          cur = "";
        } else cur += ch;
      }
      cols.push(cur);
      const c = (cols[countyIdx] || "").trim();
      if (c) counties.add(c);
    }
    finalFiles.push({
      name,
      rowCount: Math.max(0, lines.length - 1),
      counties: [...counties].sort(),
    });
  } catch {
    // skip missing
  }
}

writeFileSync(
  manifestPath,
  `${JSON.stringify(
    {
      source: "Florida DBPR CTMH public records condominium extracts",
      sourceUrl:
        "https://www2.myfloridalicense.com/condos-timeshares-mobile-homes/public-records/",
      refreshCadence: "weekly (per DBPR readme)",
      retrievedAt,
      files: finalFiles,
    },
    null,
    2,
  )}\n`,
);

console.log(`Wrote manifest with ${finalFiles.length} files → ${manifestPath}`);
