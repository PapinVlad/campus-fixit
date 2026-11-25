import { MousePointerClick } from 'lucide-react'
import { Outlet, useParams } from 'react-router'
import EmptyState from '../../components/EmptyState.jsx'
import { useMediaQuery, WIDE_LAYOUT } from '../../hooks/useMediaQuery.js'
import ReportListScreen from './ReportListScreen.jsx'
import styles from './ReportsLayout.module.css'

// /reports and /reports/:id.
// Phone: one screen at a time, the list or the detail.
// Tablet and wider: the list stays on the left, the detail opens on the
// right, so Estates can walk through reports without going back and forth.
export default function ReportsLayout() {
  const wide = useMediaQuery(WIDE_LAYOUT)
  const { id } = useParams()

  if (!wide) return id ? <Outlet /> : <ReportListScreen />

  return (
    <div className={styles.split}>
      <div className={styles.listPane}>
        <ReportListScreen selectedId={id ? Number(id) : null} />
      </div>
      <div className={styles.detailPane}>
        {/* A new key per report: the detail starts fresh, so an error message
            or a badge animation never carries over to the next report. */}
        <Outlet key={id} />
      </div>
    </div>
  )
}

// The right-hand pane on a tablet before a report is chosen.
export function NoReportSelected() {
  return (
    <EmptyState icon={MousePointerClick} title="Choose a report">
      Its photos, location and history open here.
    </EmptyState>
  )
}
