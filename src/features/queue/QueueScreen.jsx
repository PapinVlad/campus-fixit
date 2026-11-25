import { ClipboardCheck, MapPinOff, Navigation } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router'
import EmptyState from '../../components/EmptyState.jsx'
import Skeleton from '../../components/Skeleton.jsx'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useMediaQuery, WIDE_LAYOUT } from '../../hooks/useMediaQuery.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { useReports } from '../../hooks/useReports.js'
import { useRole } from '../../hooks/useRole.js'
import { sortQueue, summariseQueue } from '../../lib/queue.js'
import controls from '../../styles/controls.module.css'
import ReportsMap from '../map/ReportsMap.jsx'
import { CATEGORIES } from '../reports/categories.js'
import QueueRow from './QueueRow.jsx'
import styles from './QueueScreen.module.css'

const STATUS_FILTERS = [
  { id: '', label: 'All open' },
  { id: 'new', label: 'New' },
  { id: 'in_progress', label: 'In progress' },
]

const LOCATION_NOTES = {
  prompt: 'Finding your location…',
  denied: 'Location is blocked, so the queue stays oldest first.',
  unavailable: 'Your location is not available, so the queue stays oldest first.',
  timeout: 'Finding your location took too long. Try again.',
}

// The Estates team's work list: open reports (new and in progress), the
// longest waiting first, or the nearest first while walking the campus.
// On a tablet the same reports are on a map next to the list.
export default function QueueScreen() {
  const role = useRole()
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [nearestFirst, setNearestFirst] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const { reports, loading } = useReports({ category, status, hideResolved: true })
  const geolocation = useGeolocation()
  const wide = useMediaQuery(WIDE_LAYOUT)
  const { online } = useOnlineStatus()

  // The role is not known yet (profile still loading): show nothing rather
  // than send an Estates user away. A reporter has no queue.
  if (role === null) return null
  if (role !== 'estates') return <Navigate to="/" replace />

  // The position is asked for on this tap (a user gesture), never on load.
  function handleNearestFirst() {
    if (!nearestFirst) geolocation.request()
    setNearestFirst((value) => !value)
  }

  // A pin tapped on the tablet map: highlight its row and bring it into view.
  function handlePinSelect(id) {
    setSelectedId(id)
    if (id !== null) document.getElementById(`queue-row-${id}`)?.scrollIntoView({ block: 'nearest' })
  }

  const position = nearestFirst ? geolocation.coords : null
  const items = sortQueue(reports, position)
  const locationNote = nearestFirst ? LOCATION_NOTES[geolocation.status] : null
  const summary = summariseQueue(reports)

  const list = (
    <section className={styles.screen}>
      <div className={styles.header}>
        <h1 className={controls.screenTitle}>Queue</h1>
        {!loading && reports.length > 0 && (
          <dl className={styles.summary}>
            <div className={styles.stat} data-status="new">
              <dt>New</dt>
              <dd>{summary.newCount}</dd>
            </div>
            <div className={styles.stat} data-status="in_progress">
              <dt>In progress</dt>
              <dd>{summary.inProgressCount}</dd>
            </div>
            <div className={styles.stat}>
              <dt>Oldest</dt>
              <dd>{summary.oldest}</dd>
            </div>
          </dl>
        )}
      </div>

      <div className={styles.filters}>
        <label className="visually-hidden" htmlFor="queue-category">
          Filter by category
        </label>
        <select
          id="queue-category"
          className={controls.input}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {CATEGORIES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>

        <div className={controls.chipRail} role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={controls.chip}
              aria-pressed={status === item.id}
              onClick={() => setStatus(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className={controls.chip}
            aria-pressed={nearestFirst}
            onClick={handleNearestFirst}
          >
            <Navigation aria-hidden="true" size={16} />
            Nearest first
          </button>
        </div>
        {locationNote && (
          <p className={styles.note} role="status">
            {locationNote}
          </p>
        )}
      </div>

      {loading && <Skeleton rows={5} label="Loading the queue…" />}

      {!loading && items.length === 0 && (
        <EmptyState
          icon={ClipboardCheck}
          title={category || status ? 'Nothing matches these filters.' : 'Nothing waiting.'}
        >
          {category || status ? 'Try another category or status.' : 'Every report is resolved.'}
        </EmptyState>
      )}

      {items.length > 0 && (
        <ol className={`${controls.rowList} ${styles.list}`} aria-label="Open reports">
          {items.map(({ report, distance }) => (
            <li key={report.id}>
              <QueueRow report={report} distance={distance} selected={report.id === selectedId} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )

  if (!wide) return list

  // Tablet: the work list on the left, the same reports on a map on the right.
  return (
    <div className={styles.split}>
      <div className={styles.listPane}>{list}</div>
      <div className={styles.mapPane}>
        {/* Offline the tiles would be missing: say so instead of showing
            pins on a grey square. */}
        {online ? (
          <ReportsMap
            reports={reports}
            selectedId={selectedId}
            onSelect={handlePinSelect}
            coords={position}
          />
        ) : (
          <EmptyState icon={MapPinOff} title="Map unavailable offline">
            The queue on the left still works; the map returns with the connection.
          </EmptyState>
        )}
      </div>
    </div>
  )
}
