import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_RUNTIME_DEPENDENCIES,
  RUNTIME_DEPENDENCY_LICENCES,
  dependencyLicenceReviewQueue,
  runtimeDependencyByName,
} from "./dependency-licences";

type PackageJson = {
  dependencies?: Record<string, string>;
};

function readPackageJson(): PackageJson {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
  ) as PackageJson;
}

describe("RUNTIME_DEPENDENCY_LICENCES", () => {
  it("lists every package.json runtime dependency exactly once", () => {
    const deps = Object.keys(readPackageJson().dependencies ?? {}).sort();
    const inventoried = RUNTIME_DEPENDENCY_LICENCES.map((e) => e.name).sort();
    expect(inventoried).toEqual(deps);
  });

  it("records OSI-family licences for current runtime deps", () => {
    expect(dependencyLicenceReviewQueue()).toEqual([]);
    expect(runtimeDependencyByName("leaflet")?.spdx).toBe("BSD-2-Clause");
    expect(runtimeDependencyByName("next")?.spdx).toBe("MIT");
  });

  it("excludes Hippocratic react-leaflet from package.json", () => {
    const deps = readPackageJson().dependencies ?? {};
    for (const name of FORBIDDEN_RUNTIME_DEPENDENCIES) {
      expect(deps[name]).toBeUndefined();
    }
  });

  it("matches installed package.json licence fields when present", () => {
    for (const entry of RUNTIME_DEPENDENCY_LICENCES) {
      const pkgPath = resolve(
        process.cwd(),
        "node_modules",
        entry.name,
        "package.json",
      );
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
        license?: string;
      };
      expect(pkg.license).toBe(entry.spdx);
    }
  });
});
