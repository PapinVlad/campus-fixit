import { ImageOff } from 'lucide-react'
import { Link } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import { formatRelativeTime } from '../../lib/formatTime.js'
import CategoryChip from './CategoryChip.jsx'
import styles from './ReportCard.module.css'
import StatusBadge from './StatusBadge.jsx'
import SyncBadge from './SyncBadge.jsx'

// One row in the report list. The whole card is a link to the detail screen.
export default function ReportCard({ report }) {
  return (
    <Link to={`/reports/${report.id}`} className={styles.card}>
      <div className={styles.thumb}>
        {report.thumb ? (
          <BlobImage blob={report.thumb} alt="" className={styles.image} />
        ) : (
          <ImageOff aria-hidden="true" size={24} />
        )}
      </div>

      <div className={styles.body}>
        <h2 className={styles.title}>{report.title}</h2>
        <div className={styles.badges}>
          <CategoryChip category={report.category} />
          <StatusBadge status={report.status} />
          <SyncBadge syncStatus={report.syncStatus} syncError={report.syncError} />
        </div>
        <time className={styles.time} dateTime={new Date(report.createdAt).toISOString()}>
          {formatRelativeTime(report.createdAt)}
        </time>
      </div>
    </Link>
  )
}
