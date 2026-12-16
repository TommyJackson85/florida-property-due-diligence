import { describe, expect, it } from "vitest";
import { computeMapBbox } from "./bbox";

describe("computeMapBbox", () => {
  it("returns null without a location", () => {
    expect(computeMapBbox({})).toBeNull();
  });

  it("pads around the pin when no overlays exist", () => {
    const bbox = computeMapBbox({
      location: { lat: 25.77, lon: -80.138 },
    });
    expect(bbox).toBeTruthy();
    expect(bbox!.west).toBeLessThan(-80.138);
    expect(bbox!.east).toBeGreaterThan(-80.138);
    expect(bbox!.south).toBeLessThan(25.77);
    expect(bbox!.north).toBeGreaterThan(25.77);
  });

  it("expands to include parcel vertices", () => {
    const bbox = computeMapBbox({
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
    });
    expect(bbox!.west).toBeLessThan(-80.139);
    expect(bbox!.east).toBeGreaterThan(-80.137);
  });

  it("ignores distant flood vertices beyond the expand cap", () => {
    const bbox = computeMapBbox({
      location: { lat: 25.77, lon: -80.138 },
      floodZoneGeometry: {
        type: "Polygon",
        coordinates: [
          [
            [-80.5, 25.5],
            [-79.5, 25.5],
            [-79.5, 26.0],
            [-80.5, 26.0],
            [-80.5, 25.5],
          ],
        ],
      },
    });
    expect(bbox!.west).toBeGreaterThan(-80.2);
    expect(bbox!.east).toBeLessThan(-80.0);
  });
});
