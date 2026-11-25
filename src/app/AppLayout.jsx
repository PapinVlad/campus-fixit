import { Suspense } from 'react'
import { Outlet, useLocation, useMatch } from 'react-router'
import ScreenError from '../components/ScreenError.jsx'
import styles from './AppLayout.module.css'
import BottomNav from './BottomNav.jsx'

export default function AppLayout() {
  // The screens with two panes on a tablet get the full width; every other
  // screen keeps a comfortable reading column.
  const reportsMatch = useMatch('/reports')
  const reportMatch = useMatch('/reports/:id')
  const queueMatch = useMatch('/queue')
  const twoPane = Boolean(reportsMatch || reportMatch || queueMatch)
  const { pathname } = useLocation()

  return (
    <div className={styles.shell}>
      <main className={styles.content} data-two-pane={twoPane}>
        {/* A screen file that fails to load (offline, after an update)
            shows a way out instead of a blank page; going to another
            address clears the error. */}
        <ScreenError resetKey={pathname}>
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </ScreenError>
      </main>
      <BottomNav />
    </div>
  )
}
