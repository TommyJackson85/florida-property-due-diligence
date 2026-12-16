import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSkeletonReport } from "./fixture";
import type { Report } from "@/lib/types/report";

/** Minimal valid 1×1 PNG. */
const TINY_PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
);

describe("buildMapSnapshot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("returns null when the report has no location", async () => {
    const { buildMapSnapshot } = await import("./map-snapshot");
    await expect(buildMapSnapshot(buildSkeletonReport())).resolves.toBeNull();
  });

  it("returns a snapshot when the basemap fetch succeeds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(TINY_PNG, {
          status: 200,
          headers: { "Content-Type": "image/png" },
        });
      }),
    );
    const { buildMapSnapshot } = await import("./map-snapshot");
    const report: Report = {
      ...buildSkeletonReport("40 Alton Road, Miami Beach, FL"),
      location: { lat: 25.77, lon: -80.138 },
      parcelGeometry: {
        type: "Polygon",
        coordinates: [
          [
            [-80.139, 25.769],
            [-80.137, 25.769],
            [-80.137, 25.771],
            [-80.139, 25.771],
            [-80.139, 25.769],
          ],
        ],
      },
    };
    const snap = await buildMapSnapshot(report);
    expect(snap).toBeTruthy();
    expect(snap!.pngBytes.byteLength).toBeGreaterThan(20);
    expect(snap!.location).toEqual(report.location);
    expect(snap!.parcelGeometry?.type).toBe("Polygon");
  });

  it("returns null when the basemap fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const { buildMapSnapshot } = await import("./map-snapshot");
    const report: Report = {
      ...buildSkeletonReport(),
      location: { lat: 25.77, lon: -80.138 },
    };
    await expect(buildMapSnapshot(report)).resolves.toBeNull();
  });
});
