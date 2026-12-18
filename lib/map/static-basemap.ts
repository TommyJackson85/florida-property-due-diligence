import type { LonLatBbox } from "./bbox";
import { appUserAgent } from "@/lib/http/user-agent";

const DEFAULT_TILE_SERVICE =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/export";

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 360;

export type StaticBasemapResult = {
  pngBytes: Uint8Array;
  width: number;
  height: number;
  bbox: LonLatBbox;
};

/**
 * Soft-fetch an Esri World Street Map export PNG for a WGS84 bbox.
 * Returns null on any failure.
 */
export async function fetchStaticBasemapPng(
  bbox: LonLatBbox,
  options: {
    width?: number;
    height?: number;
    timeoutMs?: number;
    serviceUrl?: string;
  } = {},
): Promise<StaticBasemapResult | null> {
  const width = options.width ?? DEFAULT_WIDTH;
  const height = options.height ?? DEFAULT_HEIGHT;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const serviceUrl = options.serviceUrl ?? DEFAULT_TILE_SERVICE;

  try {
    const url = new URL(serviceUrl);
    url.searchParams.set(
      "bbox",
      `${bbox.west},${bbox.south},${bbox.east},${bbox.north}`,
    );
    url.searchParams.set("bboxSR", "4326");
    url.searchParams.set("imageSR", "4326");
    url.searchParams.set("size", `${width},${height}`);
    url.searchParams.set("format", "png");
    url.searchParams.set("transparent", "false");
    url.searchParams.set("f", "image");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { "User-Agent": appUserAgent() },
      });
      if (!response.ok) return null;
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("image")) return null;
      const buffer = new Uint8Array(await response.arrayBuffer());
      // Reject empty / non-image bodies; tiny PNGs (tests) are still valid.
      if (buffer.byteLength < 8) return null;
      if (buffer[0] !== 0x89 || buffer[1] !== 0x50) return null; // PNG magic
      return { pngBytes: buffer, width, height, bbox };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
