import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet'
import { hasLocation } from '../../lib/location.js'
import { isMine } from '../../lib/permissions.js'
import { getConeStyle } from '../../lib/viewCone.js'
import { DEFAULT_ZOOM, PAISLEY_CAMPUS, TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL } from './mapConfig.js'
import PinIconSprite from './PinIconSprite.jsx'
import ReportPin from './ReportPin.jsx'
import styles from './ReportsMap.module.css'
import ViewCone from './ViewCone.jsx'

// Leaflet events are only reachable from a component inside <MapContainer>.
// click: a tap on the empty map; dragstart: the user starts moving the map.
function MapEvents({ onClick, onDragStart }) {
  useMapEvents({ click: onClick, dragstart: onDragStart })
  return null
}

// The map with its pins, view cones and "you are here" dot. Used by the Map
// tab and, on a tablet, next to the Estates queue. Reports without a location
// are skipped here. The parent owns the selection and the Leaflet object.

// Default for the optional event props: Leaflet must not get `undefined`.
const noop = () => {}
export default function ReportsMap({
  reports,
  selectedId,
  onSelect,
  userId = null,
  coords = null,
  onMapReady,
  onDragStart = noop,
  onTileLoad = noop,
  onTileError = noop,
}) {
  const located = reports.filter(hasLocation)

  return (
    <>
      <PinIconSprite />
      <MapContainer
        ref={onMapReady}
        center={PAISLEY_CAMPUS}
        zoom={DEFAULT_ZOOM}
        className={styles.map}
        zoomControl={false}
      >
        <TileLayer
          attribution={TILE_ATTRIBUTION}
          url={TILE_URL}
          maxZoom={TILE_MAX_ZOOM}
          eventHandlers={{ tileload: onTileLoad, tileerror: onTileError }}
        />
        <MapEvents onClick={() => onSelect(null)} onDragStart={onDragStart} />

        {/* Cones first, so the pins are drawn on top of them. A cone is
            only drawn for a north-referenced heading; a less certain one is
            wider and fainter (getConeStyle). */}
        {located.map((report) => {
          const cone = getConeStyle(report)
          return (
            cone && (
              <ViewCone
                key={report.id}
                lat={report.lat}
                lng={report.lng}
                heading={report.heading}
                widthDeg={cone.widthDeg}
                uncertain={cone.uncertain}
              />
            )
          )
        })}

        {located.map((report) => (
          <ReportPin
            key={report.id}
            report={report}
            selected={report.id === selectedId}
            mine={isMine(report, userId)}
            onSelect={onSelect}
          />
        ))}

        {coords && (
          <CircleMarker
            center={[coords.lat, coords.lng]}
            radius={8}
            className={styles.userDot}
            interactive={false}
          />
        )}
      </MapContainer>
    </>
  )
}
