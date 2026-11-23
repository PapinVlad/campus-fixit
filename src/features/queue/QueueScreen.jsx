import { Navigation } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router'
import { useGeolocation } from '../../hooks/useGeolocation.js'
import { useReports } from '../../hooks/useReports.js'
import { useRole } from '../../hooks/useRole.js'
import { sortQueue } from '../../lib/queue.js'
import controls from '../../styles/controls.module.css'
import { CATEGORIES } from '../reports/categories.js'
import ReportCard from '../reports/ReportCard.jsx'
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
export default function QueueScreen() {
  const role = useRole()
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [nearestFirst, setNearestFirst] = useState(false)
  const { reports, loading } = useReports({ category, status, hideResolved: true })
  const geolocation = useGeolocation()

  // The role is not known yet (profile still loading): show nothing rather
  // than send an Estates user away. A reporter has no queue.
  if (role === null) return null
  if (role !== 'estates') return <Navigate to="/" replace />

  // The position is asked for on this tap (a user gesture), never on load.
  function handleNearestFirst() {
    if (!nearestFirst) geolocation.request()
    setNearestFirst((value) => !value)
  }

  const position = nearestFirst ? geolocation.coords : null
  const items = sortQueue(reports, position)
  const locationNote = nearestFirst ? LOCATION_NOTES[geolocation.status] : null

  return (
    <section className={styles.screen}>
      <h1 className={styles.heading}>Queue</h1>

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

        <div className={styles.chips} role="group" aria-label="Filter by status">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.chip}
              aria-pressed={status === item.id}
              onClick={() => setStatus(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={styles.chip}
          aria-pressed={nearestFirst}
          onClick={handleNearestFirst}
        >
          <Navigation aria-hidden="true" size={14} />
          Nearest first
        </button>
        {locationNote && (
          <p className={styles.note} role="status">
            {locationNote}
          </p>
        )}
      </div>

      {!loading && items.length === 0 && (
        <p className={styles.empty}>Nothing waiting. Every report is resolved.</p>
      )}

      <ol className={styles.list} aria-label="Open reports">
        {items.map(({ report, distance }) => (
          <li key={report.id}>
            <ReportCard report={report} />
            {distance !== null && <p className={styles.distance}>{Math.round(distance)} m away</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}
