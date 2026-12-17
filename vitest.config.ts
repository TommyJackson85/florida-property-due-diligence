import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Live ArcGIS / FDEP / FEMA network suites. Flaky or slow under CI egress;
 * run locally with `npm test` (no CI) or `npm run test:live`.
 */
const LIVE_NETWORK_TESTS = [
  "lib/check.test.ts",
  "lib/aquatic.test.ts",
  "lib/aquifer.test.ts",
  "lib/arms.test.ts",
  "lib/bmap.test.ts",
  "lib/clean-marina.test.ts",
  "lib/evac-polygon.test.ts",
  "lib/impaired.test.ts",
  "lib/mitigation.test.ts",
  "lib/nnc.test.ts",
  "lib/pws.test.ts",
  "lib/septic.test.ts",
  "lib/uic.test.ts",
  "lib/wafr.test.ts",
  "lib/wetland-polygon.test.ts",
  "lib/providers/flood.test.ts",
  "lib/providers/parcel.test.ts",
  "lib/providers/parcel-polygon.test.ts",
  "lib/report/validation-run.test.ts",
];

const isCi = process.env.CI === "true";

export default defineConfig({
  test: {
    environment: "node",
    // Live GIS suites need headroom; unit CI can stay tighter.
    testTimeout: isCi ? 30_000 : 90_000,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      ...(isCi ? LIVE_NETWORK_TESTS : []),
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
