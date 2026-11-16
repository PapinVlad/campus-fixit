import { Polygon } from 'react-leaflet'
import { getViewCone } from '../../lib/viewCone.js'
import styles from './ViewCone.module.css'

// The wedge that shows where the camera was pointing: about 50° wide and
// 25 m long, starting at the spot the photo was taken from.
export default function ViewCone({ lat, lng, heading }) {
  return (
    <Polygon
      positions={getViewCone({ lat, lng, heading })}
      // Colours come from CSS; taps go through to the map and the pins.
      pathOptions={{ className: styles.cone, interactive: false }}
    />
  )
}
