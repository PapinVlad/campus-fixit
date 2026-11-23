import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../hooks/useAuth.js'
import { useReports } from '../../hooks/useReports.js'
import controls from '../../styles/controls.module.css'
import { CATEGORIES, STATUSES } from './categories.js'
import ReportCard from './ReportCard.jsx'
import styles from './ReportListScreen.module.css'

const STATUS_FILTERS = [{ id: '', label: 'All' }, ...STATUSES]

export default function ReportListScreen() {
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

  return (
    <section className={styles.screen}>
      <h1 className={styles.heading}>Reports</h1>

      <div className={styles.filters}>
        <label className="visually-hidden" htmlFor="report-search">
          Search reports
        </label>
        <input
          id="report-search"
          type="search"
          className={controls.input}
          placeholder="Search title or description"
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
          <button
            type="button"
            className={styles.chip}
            aria-pressed={mineOnly}
            onClick={() => setMineOnly((value) => !value)}
          >
            My reports
          </button>
        </div>
      </div>

      {!loading && reports.length === 0 && (
        <div className={styles.empty}>
          {hasFilters ? (
            <p>No reports match these filters.</p>
          ) : (
            <>
              <p>No reports yet. Spotted something broken on campus?</p>
              <Link to="/capture" className={controls.primary}>
                Create the first report
              </Link>
            </>
          )}
        </div>
      )}

      <ul className={styles.list}>
        {reports.map((report) => (
          <li key={report.id}>
            <ReportCard report={report} />
          </li>
        ))}
      </ul>
    </section>
  )
}
