import { Outlet } from 'react-router'
import styles from './AppLayout.module.css'
import BottomNav from './BottomNav.jsx'

export default function AppLayout() {
  return (
    <div className={styles.shell}>
      <main className={styles.content}>
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
