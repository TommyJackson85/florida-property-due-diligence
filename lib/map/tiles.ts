/**
 * Public map tile config (client-safe NEXT_PUBLIC_* env vars).
 * Defaults to OpenStreetMap with required attribution.
 */

export const DEFAULT_MAP_TILE_URL =
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

export const DEFAULT_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

export function mapTileUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_MAP_TILE_URL?.trim();
  return fromEnv || DEFAULT_MAP_TILE_URL;
}

export function mapTileAttribution(): string {
  const fromEnv = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION?.trim();
  return fromEnv || DEFAULT_MAP_ATTRIBUTION;
}
