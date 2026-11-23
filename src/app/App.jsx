import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import OfflineBanner from '../components/OfflineBanner.jsx'
import AuthGate from '../features/auth/AuthGate.jsx'
import AuthProvider from '../features/auth/AuthProvider.jsx'
import CaptureScreen from '../features/camera/CaptureScreen.jsx'
import MapScreen from '../features/map/MapScreen.jsx'
import QueueScreen from '../features/queue/QueueScreen.jsx'
import ReportDetailScreen from '../features/reports/ReportDetailScreen.jsx'
import ReportEditScreen from '../features/reports/ReportEditScreen.jsx'
import ReportListScreen from '../features/reports/ReportListScreen.jsx'
import SettingsScreen from '../features/settings/SettingsScreen.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { useSync } from '../hooks/useSync.js'
import { requestPersistentStorage } from '../lib/storage.js'
import AppLayout from './AppLayout.jsx'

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
  // Here, above the routes, so the banner and the sync work on every screen.
  const { online } = useOnlineStatus()
  const signedInUserId = auth.status === 'signed_in' ? auth.user.id : null
  const sentCount = useSync({ online, userId: signedInUserId })

  return (
    <>
      <OfflineBanner online={online} sentCount={sentCount} />

      {/* Every screen needs a signed-in UWS account. */}
      <AuthGate online={online}>
        <Routes>
          {/* Screens that share the shell with the bottom navigation */}
          <Route element={<AppLayout />}>
            <Route index element={<MapScreen />} />
            <Route path="reports" element={<ReportListScreen />} />
            <Route path="reports/:id" element={<ReportDetailScreen />} />
            <Route path="reports/:id/edit" element={<ReportEditScreen />} />
            {/* Estates only: the screen sends anyone else to the map. */}
            <Route path="queue" element={<QueueScreen />} />
            <Route path="settings" element={<SettingsScreen />} />
          </Route>

          {/* The camera is full-screen, so it sits outside the shell */}
          <Route path="capture" element={<CaptureScreen />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthGate>
    </>
  )
}
