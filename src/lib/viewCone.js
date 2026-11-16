// The "view cone": a wedge on the map that shows where the camera was
// pointing when the photo was taken.

const METRES_PER_DEGREE_LAT = 111320 // one degree of latitude, anywhere on Earth
const ARC_STEPS = 6 // straight pieces that make up the curved far edge

const NORMAL_WIDTH_DEG = 50
const UNCERTAIN_WIDTH_DEG = 90
const POOR_ACCURACY_M = 20 // a GPS fix worse than this makes the cone "uncertain"

// How much can the recorded heading be trusted? Returns null when no cone
// should be drawn at all, otherwise { widthDeg, uncertain }.
// - No heading (an uploaded photo has none) → no cone.
// - Heading not measured from north (`headingAbsolute` is not true, which
//   includes reports saved before the field existed) → no cone: the
//   direction on the map would be made up.
// - Poor GPS accuracy, a point set by hand on the map, or a compass that
//   had asked for calibration → a wider, fainter cone: "roughly this way".
export function getConeStyle({
  heading,
  headingAbsolute,
  accuracy,
  locationSource,
  needsCalibration,
}) {
  if (heading == null || headingAbsolute !== true) return null

  const uncertain =
    needsCalibration === true ||
    locationSource === 'manual' ||
    (accuracy != null && accuracy > POOR_ACCURACY_M)
  return { widthDeg: uncertain ? UNCERTAIN_WIDTH_DEG : NORMAL_WIDTH_DEG, uncertain }
}

// The point `distance` metres away from (lat, lng) in the direction `bearing`
// (degrees clockwise from north). Over a few metres the ground can be treated
// as flat: north–south metres change the latitude, east–west metres change
// the longitude. A degree of longitude gets shorter towards the poles, hence
// the division by cos(latitude).
export function movePoint(lat, lng, bearing, distance) {
  const bearingRad = (bearing * Math.PI) / 180
  const latRad = (lat * Math.PI) / 180

  const north = distance * Math.cos(bearingRad)
  const east = distance * Math.sin(bearingRad)

  return [
    lat + north / METRES_PER_DEGREE_LAT,
    lng + east / (METRES_PER_DEGREE_LAT * Math.cos(latRad)),
  ]
}

// Polygon points [[lat, lng], ...] for Leaflet: the camera position first,
// then points along the arc from the left edge of the view to the right edge.
export function getViewCone({ lat, lng, heading }, { widthDeg = NORMAL_WIDTH_DEG, lengthM = 25 } = {}) {
  const points = [[lat, lng]]

  for (let step = 0; step <= ARC_STEPS; step += 1) {
    const bearing = heading - widthDeg / 2 + (widthDeg * step) / ARC_STEPS
    points.push(movePoint(lat, lng, bearing, lengthM))
  }

  return points
}
