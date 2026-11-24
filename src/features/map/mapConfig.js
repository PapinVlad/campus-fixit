// Shared by the map screen and the location picker.

// UWS Paisley campus: where a map opens when no better point is known.
export const PAISLEY_CAMPUS = [55.8438, -4.4299]
export const DEFAULT_ZOOM = 17

// OpenStreetMap's tile server; its usage policy requires the attribution.
// One host (OSM no longer recommends a/b/c subdomains), so each tile has one
// cache key in the service worker.
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
export const TILE_MAX_ZOOM = 19
