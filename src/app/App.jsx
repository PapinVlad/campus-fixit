import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import OfflineBanner from '../components/OfflineBanner.jsx'
import AuthGate from '../features/auth/AuthGate.jsx'
import AuthProvider from '../features/auth/AuthProvider.jsx'
import CaptureScreen from '../features/camera/CaptureScreen.jsx'
import MapScreen from '../features/map/MapScreen.jsx'
import ReportDetailScreen from '../features/reports/ReportDetailScreen.jsx'
import ReportEditScreen from '../features/reports/ReportEditScreen.jsx'
import ReportListScreen from '../features/reports/ReportListScreen.jsx'
import SettingsScreen from '../features/settings/SettingsScreen.jsx'
import { useOnlineStatus } from '../hooks/useOnlineStatus.js'
import { useSyncQueue } from '../hooks/useSyncQueue.js'
import { requestPersistentStorage } from '../lib/storage.js'
import AppLayout from './AppLayout.jsx'

export default function App() {
  // Here, above the routes, so the banner and the queue work on every screen.
  const { online } = useOnlineStatus()
  const sentCount = useSyncQueue(online)

  // Once per start: ask the browser not to clear the app's data when the
  // device runs short of space. Chrome shows no prompt for this; it does
  // nothing when already granted or when the API is missing. Settings shows
  // the result.
  useEffect(() => {
    requestPersistentStorage()
  }, [])

  return (
    <AuthProvider>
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
            <Route path="settings" element={<SettingsScreen />} />
          </Route>

          {/* The camera is full-screen, so it sits outside the shell */}
          <Route path="capture" element={<CaptureScreen />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthGate>
    </AuthProvider>
  )
}
