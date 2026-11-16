import { useNavigate, useParams } from 'react-router'
import { saveReportEdit } from '../../db/reportsRepository.js'
import { useReport } from '../../hooks/useReport.js'
import styles from './ReportEditScreen.module.css'
import ReportForm from './ReportForm.jsx'
import ReportNotFound from './ReportNotFound.jsx'

export default function ReportEditScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { report, photos, loading } = useReport(id)

  if (loading) return null
  if (!report) return <ReportNotFound />

  const detailPath = `/reports/${report.id}`

  async function handleSubmit({ fields, newPhotos, removedPhotoIds }) {
    // As on the detail screen: a photo added to a resolved report shows the
    // result, so it is stored as an "after" photo.
    const kind = report.status === 'resolved' ? 'after' : 'before'
    await saveReportEdit(report.id, fields, {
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
        submitLabel="Save changes"
        cancelTo={detailPath}
        onSubmit={handleSubmit}
      />
    </section>
  )
}
