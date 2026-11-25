import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import OfflineBanner from '../components/OfflineBanner.jsx'
import ScreenError from '../components/ScreenError.jsx'
import UpdatePrompt from '../components/UpdatePrompt.jsx'
import AuthGate from '../features/auth/AuthGate.jsx'
import AuthProvider from '../features/auth/AuthProvider.jsx'
import ReportsLayout, { NoReportSelected } from '../features/reports/ReportsLayout.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { useSync } from '../hooks/useSync.js'
import { useTheme } from '../hooks/useTheme.js'
import { requestPersistentStorage } from '../lib/storage.js'
import AppLayout from './AppLayout.jsx'

// The heavy screens (Leaflet map, camera, forms) load as separate files when
// first opened, so the sign-in screen and the list start faster. The service
// worker precaches these files too, so they still open offline.
const MapScreen = lazy(() => import('../features/map/MapScreen.jsx'))
const CaptureScreen = lazy(() => import('../features/camera/CaptureScreen.jsx'))
const QueueScreen = lazy(() => import('../features/queue/QueueScreen.jsx'))
const ReportDetailScreen = lazy(() => import('../features/reports/ReportDetailScreen.jsx'))
const ReportEditScreen = lazy(() => import('../features/reports/ReportEditScreen.jsx'))
const SettingsScreen = lazy(() => import('../features/settings/SettingsScreen.jsx'))

export default function App() {
  // Once per start: ask the browser not to clear the app's data when the
  // device runs short of space. Chrome shows no prompt for this; it does
  // nothing when already granted or when the API is missing. Settings shows
  // the result.
  useEffect(() => {
    requestPersistentStorage()
  }, [])

  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

// Inside AuthProvider, so the sync knows who is signed in.
function AppContent() {
  const auth = useAuth()
  const { pathname } = useLocation()
  // Here, above the routes, so the banner and the sync work on every screen.
  const { online } = useOnlineStatus()
  const signedInUserId = auth.status === 'signed_in' ? auth.user.id : null
  const sentCount = useSync({ online, userId: signedInUserId })
  // Keeps <html data-theme> in step with Settings → Appearance and the system.
  useTheme()

  return (
    <>
      <OfflineBanner online={online} sentCount={sentCount} />
      <UpdatePrompt />

      {/* Every screen needs a signed-in UWS account. */}
      <AuthGate online={online}>
        {/* Catches a screen file that cannot load (the camera screen sits
            outside AppLayout, which has its own boundary around the shell). */}
        <ScreenError resetKey={pathname}>
          {/* A screen file loads in a few ms (from the service worker cache
              when offline), so nothing is shown meanwhile. */}
          <Suspense fallback={null}>
            <Routes>
              {/* Screens that share the shell with the bottom navigation */}
              <Route element={<AppLayout />}>
                <Route index element={<MapScreen />} />
                {/* List and detail: one at a time on a phone, side by side on a tablet */}
                <Route path="reports" element={<ReportsLayout />}>
                  <Route index element={<NoReportSelected />} />
                  <Route path=":id" element={<ReportDetailScreen />} />
                </Route>
                <Route path="reports/:id/edit" element={<ReportEditScreen />} />
                {/* Estates only: the screen sends anyone else to the map. */}
                <Route path="queue" element={<QueueScreen />} />
                <Route path="settings" element={<SettingsScreen />} />
              </Route>

              {/* The camera is full-screen, so it sits outside the shell */}
              <Route path="capture" element={<CaptureScreen />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ScreenError>
      </AuthGate>
    </>
  )
}
