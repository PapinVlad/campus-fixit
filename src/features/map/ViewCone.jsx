import { Polygon } from 'react-leaflet'
import { getViewCone } from '../../lib/viewCone.js'
import styles from './ViewCone.module.css'

// The wedge that shows where the camera was pointing: 25 m long, starting at
// the spot the photo was taken from. `widthDeg` and `uncertain` come from
// getConeStyle(): a heading we trust less is drawn wider and fainter.
export default function ViewCone({ lat, lng, heading, widthDeg, uncertain = false }) {
  return (
    <Polygon
      positions={getViewCone({ lat, lng, heading }, { widthDeg })}
      // Colours come from CSS; taps go through to the map and the pins.
      // className and interactive are read once, when Leaflet creates the
      // shape, so they are props of their own (pathOptions is only for
      // style values such as color and weight).
      className={uncertain ? `${styles.cone} ${styles.uncertain}` : styles.cone}
      interactive={false}
    />
  )
}
