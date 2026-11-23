import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, ClipboardList, List, Map, Settings } from 'lucide-react'
import { NavLink } from 'react-router'
import { db } from '../db/db.js'
import { useRole } from '../hooks/useRole.js'
import styles from './BottomNav.module.css'

// Open reports: what the Estates queue holds.
function countOpenReports() {
  return db.reports.where('status').anyOf('new', 'in_progress').count()
}

// NavLink adds the "active" class and aria-current="page" to the current tab.
// Estates get a fifth tab, "Queue", with the number of open reports.
export default function BottomNav() {
  const isEstates = useRole() === 'estates'
  const openCount = useLiveQuery(() => (isEstates ? countOpenReports() : 0), [isEstates], 0)

  return (
    <nav className={styles.nav} aria-label="Main" data-tabs={isEstates ? 5 : 4}>
      <NavLink to="/" end className={styles.item}>
        <Map aria-hidden="true" size={24} />
        <span>Map</span>
      </NavLink>

      <NavLink to="/reports" className={styles.item}>
        <List aria-hidden="true" size={24} />
        <span>Reports</span>
      </NavLink>

      <NavLink to="/capture" className={styles.capture}>
        <Camera aria-hidden="true" size={26} />
        <span>Capture</span>
      </NavLink>

      {isEstates && (
        <NavLink
          to="/queue"
          className={styles.item}
          aria-label={`Queue, ${openCount} open report${openCount === 1 ? '' : 's'}`}
        >
          <span className={styles.iconWithBadge}>
            <ClipboardList aria-hidden="true" size={24} />
            {openCount > 0 && (
              <span className={styles.badge} aria-hidden="true">
                {openCount > 99 ? '99+' : openCount}
              </span>
            )}
          </span>
          <span aria-hidden="true">Queue</span>
        </NavLink>
      )}

      <NavLink to="/settings" className={styles.item}>
        <Settings aria-hidden="true" size={24} />
        <span>Settings</span>
      </NavLink>
    </nav>
  )
}
