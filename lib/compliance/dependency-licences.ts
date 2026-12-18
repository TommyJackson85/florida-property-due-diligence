/**
 * Direct runtime npm dependency licence inventory.
 * Technical record from package.json licence fields — not legal advice.
 */

export type DependencyLicenceEntry = {
  name: string;
  /** Declared SPDX (or SPDX-like) licence id from the package. */
  spdx: string;
  /** Why this package is a production dependency. */
  purpose: string;
  /** False for licences counsel typically flags (e.g. Hippocratic). */
  osiApprovedFamily: boolean;
};

/**
 * Expected licences for `package.json` `dependencies` (not devDependencies).
 * Keep in sync when adding or upgrading runtime packages.
 */
export const RUNTIME_DEPENDENCY_LICENCES: readonly DependencyLicenceEntry[] = [
  {
    name: "leaflet",
    spdx: "BSD-2-Clause",
    purpose: "Report map tiles / overlays (imperative API)",
    osiApprovedFamily: true,
  },
  {
    name: "next",
    spdx: "MIT",
    purpose: "App Router web framework",
    osiApprovedFamily: true,
  },
  {
    name: "pdf-lib",
    spdx: "MIT",
    purpose: "PDF report export",
    osiApprovedFamily: true,
  },
  {
    name: "react",
    spdx: "MIT",
    purpose: "UI",
    osiApprovedFamily: true,
  },
  {
    name: "react-dom",
    spdx: "MIT",
    purpose: "UI DOM renderer",
    osiApprovedFamily: true,
  },
] as const;

/** Packages deliberately not used due to licence / policy. */
export const FORBIDDEN_RUNTIME_DEPENDENCIES: readonly string[] = [
  "react-leaflet",
  "@react-leaflet/core",
];

export function runtimeDependencyByName(
  name: string,
): DependencyLicenceEntry | undefined {
  return RUNTIME_DEPENDENCY_LICENCES.find((entry) => entry.name === name);
}

/** Entries counsel should review (non-OSI-family or empty SPDX). */
export function dependencyLicenceReviewQueue(): DependencyLicenceEntry[] {
  return RUNTIME_DEPENDENCY_LICENCES.filter(
    (entry) => !entry.osiApprovedFamily || !entry.spdx.trim(),
  );
}
