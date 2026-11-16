const OPTIONS = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }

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
