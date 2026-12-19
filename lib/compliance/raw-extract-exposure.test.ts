import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAW_EXTRACT_PATHS = [
  "data/dbpr/condo/Condo_CW.csv",
  "data/dbpr/condo/Condo_MD.csv",
  "data/dbpr/condo/Condo_NF.csv",
  "data/dbpr/condo/condo_CE.csv",
  "data/dbpr/condo/condo_PB.csv",
  "data/dbpr/sirs/pre_july_2025.json",
  "data/dbpr/sirs/july_2025_onward.json",
  "data/dbpr/sirs/pre_july_2025.raw.csv",
  "data/dbpr/sirs/july_2025_onward.raw.csv",
  "data/sunbiz/entities.json",
] as const;

const RAW_MARKERS = [
  "Condo_CW.csv",
  "Condo_MD.csv",
  "Condo_NF.csv",
  "condo_CE.csv",
  "condo_PB.csv",
  "pre_july_2025.json",
  "july_2025_onward.json",
  "entities.json",
  "data/sunbiz/entities.json",
] as const;

function walkFiles(dir: string, into: string[]): void {
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    const stat = statSync(abs);
    if (stat.isDirectory()) walkFiles(abs, into);
    else into.push(abs);
  }
}

describe("raw extract public exposure", () => {
  it("fails if raw DBPR or Sunbiz extract files are committed", () => {
    const tracked = execFileSync("git", ["ls-files", "-z"], {
      cwd: process.cwd(),
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean);

    for (const rel of RAW_EXTRACT_PATHS) {
      expect(tracked, `${rel} must not be tracked`).not.toContain(rel);
    }
    expect(
      tracked.some(
        (file) =>
          file.startsWith("data/dbpr/condo/") && file.endsWith(".csv"),
      ),
    ).toBe(false);
    expect(
      tracked.some(
        (file) =>
          file === "data/dbpr/sirs/pre_july_2025.json" ||
          file === "data/dbpr/sirs/july_2025_onward.json" ||
          (file.startsWith("data/dbpr/sirs/") && file.endsWith(".raw.csv")),
      ),
    ).toBe(false);
    expect(tracked).not.toContain("data/sunbiz/entities.json");
  });

  it("fails if a public route or export serves raw extract files", () => {
    const roots = [
      path.join(process.cwd(), "app"),
      path.join(process.cwd(), "public"),
      path.join(process.cwd(), "lib", "report"),
    ];
    const files: string[] = [];
    for (const root of roots) {
      walkFiles(root, files);
    }

    const served = files.filter((file) => {
      const rel = path.relative(process.cwd(), file);
      if (rel.endsWith(".test.ts") || rel.endsWith(".test.tsx")) return false;
      if (!/\.(ts|tsx|js|mjs|json|csv|md)$/.test(rel)) return false;
      const text = readFileSync(file, "utf8");
      return RAW_MARKERS.some((marker) => text.includes(marker));
    });

    expect(served).toEqual([]);
  });
});
