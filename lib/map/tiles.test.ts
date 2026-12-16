import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_MAP_TILE_URL,
  mapTileAttribution,
  mapTileUrl,
} from "./tiles";

describe("map tiles config", () => {
  const prevUrl = process.env.NEXT_PUBLIC_MAP_TILE_URL;
  const prevAttr = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION;

  afterEach(() => {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_MAP_TILE_URL;
    else process.env.NEXT_PUBLIC_MAP_TILE_URL = prevUrl;
    if (prevAttr === undefined) delete process.env.NEXT_PUBLIC_MAP_ATTRIBUTION;
    else process.env.NEXT_PUBLIC_MAP_ATTRIBUTION = prevAttr;
  });

  it("defaults to Esri World Street Map URL and attribution", () => {
    delete process.env.NEXT_PUBLIC_MAP_TILE_URL;
    delete process.env.NEXT_PUBLIC_MAP_ATTRIBUTION;
    expect(mapTileUrl()).toBe(DEFAULT_MAP_TILE_URL);
    expect(mapTileUrl()).toContain("arcgisonline.com");
    expect(mapTileAttribution()).toContain("Esri");
  });

  it("reads overrides from NEXT_PUBLIC env", () => {
    process.env.NEXT_PUBLIC_MAP_TILE_URL = "https://example.test/{z}/{x}/{y}.png";
    process.env.NEXT_PUBLIC_MAP_ATTRIBUTION = "Example tiles";
    expect(mapTileUrl()).toBe("https://example.test/{z}/{x}/{y}.png");
    expect(mapTileAttribution()).toBe("Example tiles");
  });
});
