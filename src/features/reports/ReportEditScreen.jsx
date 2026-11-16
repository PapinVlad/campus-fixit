import { useNavigate, useParams } from 'react-router'
import { addPhoto, deletePhoto, updateReport } from '../../db/reportsRepository.js'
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
    await updateReport(report.id, fields)
    for (const photo of newPhotos) {
      await addPhoto(report.id, photo)
    }
    for (const photoId of removedPhotoIds) {
      await deletePhoto(photoId)
    }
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
