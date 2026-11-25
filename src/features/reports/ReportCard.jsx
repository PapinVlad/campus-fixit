import { ImageOff } from 'lucide-react'
import { Link } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import { formatRelativeTime } from '../../lib/formatTime.js'
import { getCategoryLabel } from './categories.js'
import CategoryIcon from './CategoryIcon.jsx'
import styles from './ReportCard.module.css'
import StatusBadge from './StatusBadge.jsx'
import SyncBadge from './SyncBadge.jsx'

// One row in a report list. The whole row is a link to the detail screen.
// `aside` is an optional extra line (the Queue puts the distance there);
// `selected` marks the report open next to the list on a tablet.
export default function ReportCard({ report, aside = null, selected = false }) {
  return (
    <Link
      to={`/reports/${report.id}`}
      className={styles.card}
      data-category={report.category}
      aria-current={selected ? 'page' : undefined}
    >
      <div className={styles.thumb}>
        {report.thumb ? (
          <BlobImage blob={report.thumb} alt="" className={styles.image} loading="lazy" />
        ) : (
          <ImageOff aria-hidden="true" size={22} />
        )}
        <span className={styles.categoryIcon}>
          <CategoryIcon category={report.category} size="sm" />
        </span>
      </div>

      <div className={styles.body}>
        <h2 className={styles.title}>{report.title}</h2>
        <p className={styles.meta}>{getCategoryLabel(report.category)}</p>
        <div className={styles.badges}>
          <StatusBadge status={report.status} />
          <SyncBadge syncStatus={report.syncStatus} syncError={report.syncError} />
          <time className={styles.time} dateTime={new Date(report.createdAt).toISOString()}>
            {formatRelativeTime(report.createdAt)}
          </time>
        </div>
        {aside}
      </div>
    </Link>
  )
}
