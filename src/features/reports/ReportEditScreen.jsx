import { Link, useNavigate, useParams } from 'react-router'
import { saveReportEdit } from '../../db/reportsRepository.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useReport } from '../../hooks/useReport.js'
import { canEditReport } from '../../lib/permissions.js'
import controls from '../../styles/controls.module.css'
import styles from './ReportEditScreen.module.css'
import ReportForm from './ReportForm.jsx'
import ReportNotFound from './ReportNotFound.jsx'

export default function ReportEditScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { report, photos, loading } = useReport(id)
  const auth = useAuth()

  if (loading) return null
  if (!report) return <ReportNotFound />

  const detailPath = `/reports/${report.id}`

  // The Edit button is hidden then, but the address can still be typed.
  if (!canEditReport(report, auth?.user?.id ?? null)) {
    return (
      <section className={styles.screen}>
        <h1 className={styles.heading}>This report can no longer be edited</h1>
        <p>Only the person who reported it can edit it, and only while it is new.</p>
        <Link to={detailPath} className={controls.button}>
          Back to the report
        </Link>
      </section>
    )
  }
  // The saved location; null lets the form offer "Set on map".
  const savedLocation =
    report.lat !== null && report.lng !== null
      ? {
          lat: report.lat,
          lng: report.lng,
          accuracy: report.accuracy,
          locationSource: report.locationSource,
        }
      : null

  async function handleSubmit({ fields, newPhotos, removedPhotoIds, manualLocation }) {
    // As on the detail screen: a photo added to a resolved report shows the
    // result, so it is stored as an "after" photo.
    const kind = report.status === 'resolved' ? 'after' : 'before'
    // A point set on the map: saved as 'manual', without an accuracy.
    const locationFields = manualLocation
      ? { ...manualLocation, accuracy: null, locationSource: 'manual' }
      : {}
    await saveReportEdit(report.id, { ...fields, ...locationFields }, {
      newPhotos: newPhotos.map((photo) => ({ ...photo, kind })),
      removedPhotoIds,
    })
    navigate(detailPath)
  }

  return (
    <section className={styles.screen}>
      <h1 className={styles.heading}>Edit report</h1>
      <ReportForm
        initialValues={report}
        existingPhotos={photos}
        baseLocation={savedLocation}
        submitLabel="Save changes"
        cancelTo={detailPath}
        onSubmit={handleSubmit}
      />
    </section>
  )
}
