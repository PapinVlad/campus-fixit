import { Navigate, Route, Routes } from 'react-router'
import CaptureScreen from '../features/camera/CaptureScreen.jsx'
import MapScreen from '../features/map/MapScreen.jsx'
import ReportDetailScreen from '../features/reports/ReportDetailScreen.jsx'
import ReportEditScreen from '../features/reports/ReportEditScreen.jsx'
import ReportListScreen from '../features/reports/ReportListScreen.jsx'
import SettingsScreen from '../features/settings/SettingsScreen.jsx'
import AppLayout from './AppLayout.jsx'

export default function App() {
  return (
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
  )
}
