import { Camera, SearchX } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import EmptyState from '../../components/EmptyState.jsx'
import Skeleton from '../../components/Skeleton.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useReports } from '../../hooks/useReports.js'
import controls from '../../styles/controls.module.css'
import { CATEGORIES, STATUSES } from './categories.js'
import ReportCard from './ReportCard.jsx'
import styles from './ReportListScreen.module.css'

const STATUS_FILTERS = [{ id: '', label: 'All' }, ...STATUSES]

// selectedId: the report open next to the list on a tablet (ReportsLayout).
export default function ReportListScreen({ selectedId = null }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [mineOnly, setMineOnly] = useState(false)
  // null outside AuthProvider (screen tests): "Mine" = not synced yet.
  const userId = useAuth()?.user?.id ?? null
  const { reports, loading } = useReports({
    category,
    status,
    search,
    mineOf: mineOnly ? userId : undefined,
  })

  const hasFilters = search !== '' || category !== '' || status !== '' || mineOnly

  function clearFilters() {
    setSearch('')
    setCategory('')
    setStatus('')
    setMineOnly(false)
  }

  return (
    <section className={styles.screen}>
      <h1 className={controls.screenTitle}>Reports</h1>

      <div className={styles.filters}>
        <label className="visually-hidden" htmlFor="report-search">
          Search reports
        </label>
        <input
          id="report-search"
          type="search"
          className={controls.input}
          placeholder="Search title or description…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <label className="visually-hidden" htmlFor="report-category">
          Filter by category
        </label>
        <select
          id="report-category"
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

        <div className={`${controls.chipRail} ${styles.chips}`} role="group" aria-label="Filter by status">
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
            aria-pressed={mineOnly}
            onClick={() => setMineOnly((value) => !value)}
          >
            My reports
          </button>
        </div>
      </div>

      {loading && <Skeleton rows={4} label="Loading reports…" />}

      {!loading && reports.length === 0 &&
        (hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No reports match these filters."
            action={
              <button type="button" className={controls.button} onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={Camera}
            title="No reports yet."
            action={
              <Link to="/capture" className={controls.primary}>
                Create the first report
              </Link>
            }
          >
            Spotted something broken on campus? A photo and a category is all it takes.
          </EmptyState>
        ))}

      {reports.length > 0 && (
        <ul className={controls.rowList}>
          {reports.map((report) => (
            <li key={report.id}>
              <ReportCard report={report} selected={report.id === selectedId} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
