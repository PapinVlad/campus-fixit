import { LocateFixed, MapPinOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import EmptyState from '../../components/EmptyState.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { useReports } from '../../hooks/useReports.js'
import { hasLocation } from '../../lib/location.js'
import controls from '../../styles/controls.module.css'
import ReportCard from '../reports/ReportCard.jsx'
import MapFilters from './MapFilters.jsx'
import styles from './MapScreen.module.css'
import ReportPreviewSheet from './ReportPreviewSheet.jsx'
import ReportsMap from './ReportsMap.jsx'

const LOCATION_NOTES = {
  prompt: 'Finding your location…',
  denied: 'Location is blocked, so the map shows the Paisley campus.',
  unavailable: 'Your location is not available, so the map shows the Paisley campus.',
  timeout: 'Finding your location took too long. Try again.',
}

export default function MapScreen() {
  const [category, setCategory] = useState('')
  // Everyone sees the open reports; resolved ones only on request.
  const [showResolved, setShowResolved] = useState(false)
  const [mineOnly, setMineOnly] = useState(false)
  // null outside AuthProvider (screen tests).
  const userId = useAuth()?.user?.id ?? null
  const [selectedId, setSelectedId] = useState(null)
  // The Leaflet map object, handed over by <MapContainer ref>.
  const [map, setMap] = useState(null)
  // Should the map jump to the user's position when it is known?
  // Yes at the start and after "Locate me"; no once the user has moved the
  // map, so a late GPS fix does not pull it away from what they are looking at.
  const [followUser, setFollowUser] = useState(true)

  // Map pictures ("tiles") come from the network. `tilesLoaded` and
  // `tilesFailed` say what happened to them since the screen opened.
  const [tilesLoaded, setTilesLoaded] = useState(false)
  const [tilesFailed, setTilesFailed] = useState(false)
  const { online } = useOnlineStatus()

  const { reports, loading } = useReports({
    category,
    hideResolved: !showResolved,
    mineOf: mineOnly ? userId : undefined,
  })
  const geolocation = useGeolocation()
  const { coords, permission, request } = geolocation

  // Ask for the position on load only when it is already allowed, so no
  // permission prompt appears out of nowhere. Otherwise "Locate me" asks.
  useEffect(() => {
    if (permission === 'granted') request()
  }, [permission, request])

  // MapContainer's `center` prop is only read once, so the map is moved
  // through the Leaflet object when the position arrives.
  const userLat = coords?.lat ?? null
  const userLng = coords?.lng ?? null
  useEffect(() => {
    if (map && followUser && userLat !== null) map.setView([userLat, userLng])
  }, [map, followUser, userLat, userLng])

  function handleLocate() {
    setFollowUser(true)
    request()
  }

  // A filter may hide the selected report, so the preview is closed too.
  function handleCategoryChange(newCategory) {
    setCategory(newCategory)
    setSelectedId(null)
  }

  function handleShowResolvedChange() {
    setShowResolved((value) => !value)
    setSelectedId(null)
  }

  function handleMineOnlyChange() {
    setMineOnly((value) => !value)
    setSelectedId(null)
  }

  // Offline and not a single tile could be shown: a grey square with pins
  // helps nobody, so the same reports are shown as a list instead. As soon
  // as the connection is back, `online` is true and the map returns.
  // (If some tiles did load, e.g. from the cache, the map stays.)
  const mapUnavailable = !online && tilesFailed && !tilesLoaded

  const locatedReports = reports.filter(hasLocation)
  const hiddenCount = reports.length - locatedReports.length
  // null when nothing is selected (or the selected report was deleted meanwhile).
  const selectedReport = locatedReports.find((report) => report.id === selectedId) ?? null
  const locationNote = LOCATION_NOTES[geolocation.status]

  if (mapUnavailable) {
    return (
      <section className={styles.listScreen}>
        <h1 className="visually-hidden">Campus map</h1>

        <MapFilters
          category={category}
          showResolved={showResolved}
          mineOnly={mineOnly}
          onCategoryChange={handleCategoryChange}
          onShowResolvedChange={handleShowResolvedChange}
          onMineOnlyChange={handleMineOnlyChange}
        />

        <p className={styles.unavailable} role="status">
          <MapPinOff aria-hidden="true" size={20} />
          Map unavailable offline — showing list
        </p>

        {!loading && reports.length === 0 && (
          <EmptyState
            title={category || mineOnly ? 'No reports match these filters.' : 'No open reports.'}
          />
        )}

        {reports.length > 0 && (
          <ul className={controls.rowList}>
            {reports.map((report) => (
              <li key={report.id}>
                <ReportCard report={report} />
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  }

  return (
    <section className={styles.screen}>
      <h1 className="visually-hidden">Campus map</h1>

      <ReportsMap
        reports={reports}
        selectedId={selectedId}
        onSelect={setSelectedId}
        userId={userId}
        coords={coords}
        onMapReady={setMap}
        onDragStart={() => setFollowUser(false)}
        onTileLoad={() => setTilesLoaded(true)}
        onTileError={() => setTilesFailed(true)}
      />

      <div className={styles.top}>
        <MapFilters
          category={category}
          showResolved={showResolved}
          mineOnly={mineOnly}
          onCategoryChange={handleCategoryChange}
          onShowResolvedChange={handleShowResolvedChange}
          onMineOnlyChange={handleMineOnlyChange}
        />

        <div className={styles.notes} role="status">
          {locationNote && <p className={styles.note}>{locationNote}</p>}
          {!loading && reports.length === 0 && (
            <p className={styles.note}>
              {category || mineOnly ? 'No reports match these filters.' : 'No open reports.'}
            </p>
          )}
          {hiddenCount > 0 && (
            <p className={styles.note}>
              {hiddenCount === 1
                ? '1 report has no location and is not on the map.'
                : `${hiddenCount} reports have no location and are not on the map.`}
            </p>
          )}
        </div>
      </div>

      <div className={styles.bottom}>
        <button
          type="button"
          className={styles.locate}
          aria-label="Locate me"
          onClick={handleLocate}
        >
          <LocateFixed aria-hidden="true" size={22} />
        </button>

        {selectedReport && (
          <ReportPreviewSheet report={selectedReport} onClose={() => setSelectedId(null)} />
        )}
      </div>
    </section>
  )
}
