/**
 * Public map tile config (client-safe NEXT_PUBLIC_* env vars).
 * Defaults to Esri World Street Map (reliable under privacy blockers that
 * often strip *.tile.openstreetmap.org).
 */

export const DEFAULT_MAP_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

export const DEFAULT_MAP_ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>';

export function mapTileUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_MAP_TILE_URL?.trim();
  return fromEnv || DEFAULT_MAP_TILE_URL;
}

export function mapTileAttribution(): string {
  const fromEnv = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION?.trim();
  return fromEnv || DEFAULT_MAP_ATTRIBUTION;
}
