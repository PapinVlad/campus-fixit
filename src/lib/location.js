const OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
const METRES_PER_DEGREE_LAT = 111320 // one degree of latitude, anywhere on Earth

// Metres between two points { lat, lng }. Over campus distances the ground
// can be treated as flat (Pythagoras); a degree of longitude gets shorter
// towards the poles, hence the cos(latitude).
export function distanceMetres(a, b) {
  const midLatRad = (((a.lat + b.lat) / 2) * Math.PI) / 180
  const north = (b.lat - a.lat) * METRES_PER_DEGREE_LAT
  const east = (b.lng - a.lng) * METRES_PER_DEGREE_LAT * Math.cos(midLatRad)
  return Math.sqrt(north * north + east * east)
}

// True when a report (or photo) can be put on a map. `!= null` also covers
// `undefined` in rows saved by older versions.
export function hasLocation(item) {
  return item.lat != null && item.lng != null
}

// Where is the report? In order: the first photo that has a location (a
// camera photo's GPS fix, or what the user chose for an uploaded photo),
// then a point the user set on the map, then `current`: what was known
// anyway (the "Add my location" fix, or the saved location on edit).
// Returns { lat, lng, accuracy, locationSource }, all null when nothing is known.
export function pickReportLocation({ photos = [], manual = null, current = null }) {
  const located = photos.find(hasLocation)
  if (located) {
    return {
      lat: located.lat,
      lng: located.lng,
      accuracy: located.accuracy ?? null,
      locationSource: located.locationSource ?? 'gps',
    }
  }
  if (manual) return { lat: manual.lat, lng: manual.lng, accuracy: null, locationSource: 'manual' }
  if (current) return { ...current, locationSource: current.locationSource ?? 'gps' }
  return { lat: null, lng: null, accuracy: null, locationSource: null }
}

// Text for a location: "55.84370, -4.42990 (±8 m)" for a GPS fix,
// "55.84370, -4.42990 · Location set manually" for a point picked on the map
// (it has no accuracy: nobody measured it).
export function formatLocation({ lat, lng, accuracy, locationSource }) {
  if (lat == null || lng == null) return 'Not recorded'

  const point = `${lat.toFixed(5)}, ${lng.toFixed(5)}`
  if (locationSource === 'manual') return `${point} · Location set manually`
  return accuracy != null ? `${point} (±${Math.round(accuracy)} m)` : point
}

// One position as a promise: { lat, lng, accuracy }, or null when it cannot
// be found (no API, blocked, switched off, timeout). It never rejects, so a
// missing location cannot break whatever is waiting for it.
// Call it only when the permission is already granted, or from a click:
// otherwise the browser shows its prompt out of nowhere.
export function getCurrentLocation() {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve(null)
      return
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      () => resolve(null),
      OPTIONS,
    )
  })
}
