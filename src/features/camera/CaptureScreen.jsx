import { X } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { createReport } from '../../db/reportsRepository.js'
import ReportForm from '../reports/ReportForm.jsx'
import styles from './CaptureScreen.module.css'

// Full-screen route without the bottom navigation.
// S1: the new-report form with a photo picker. S2 puts the evidence camera
// in front of it; the picker then stays as the fallback when the camera is denied.
export default function CaptureScreen() {
  const navigate = useNavigate()

  async function handleSubmit({ fields, newPhotos }) {
    const id = await createReport(fields, newPhotos)
    // replace: Back from the new report should not reopen the filled-in form.
    navigate(`/reports/${id}`, { replace: true })
  }

  return (
    <main className={styles.screen}>
      <header className={styles.header}>
        <Link to="/" className={styles.close} aria-label="Close">
          <X aria-hidden="true" size={24} />
        </Link>
        <h1 className={styles.title}>New report</h1>
      </header>

      <ReportForm submitLabel="Save report" cancelTo="/" onSubmit={handleSubmit} />
    </main>
  )
}
