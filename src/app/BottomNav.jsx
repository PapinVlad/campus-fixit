import { Camera, List, Map, Settings } from 'lucide-react'
import { NavLink } from 'react-router'
import styles from './BottomNav.module.css'

// NavLink adds the "active" class and aria-current="page" to the current tab.
export default function BottomNav() {
  return (
    <nav className={styles.nav} aria-label="Main">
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

      <NavLink to="/settings" className={styles.item}>
        <Settings aria-hidden="true" size={24} />
        <span>Settings</span>
      </NavLink>
    </nav>
  )
}
