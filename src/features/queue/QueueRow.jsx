import { Link } from 'react-router'
import { formatAge } from '../../lib/formatTime.js'
import { getCategoryLabel } from '../reports/categories.js'
import CategoryIcon from '../reports/CategoryIcon.jsx'
import StatusBadge from '../reports/StatusBadge.jsx'
import styles from './QueueRow.module.css'

// One line of the Estates work list, built to be scanned on a round:
// how long it has waited (big number), what it is (icon), what to do (title),
// how far away (when sorted by distance).
export default function QueueRow({ report, distance, selected }) {
  const age = formatAge(report.createdAt)

  return (
    <Link
      id={`queue-row-${report.id}`}
      to={`/reports/${report.id}`}
      className={styles.row}
      data-category={report.category}
      aria-current={selected ? 'true' : undefined}
    >
      <span className={styles.age}>
        <span aria-hidden="true">{age.short}</span>
        <span className="visually-hidden">Waiting {age.long}</span>
      </span>

      <CategoryIcon category={report.category} size="lg" />

      <div className={styles.body}>
        <h2 className={styles.title}>{report.title}</h2>
        <span className={styles.meta}>
          {getCategoryLabel(report.category)}
          {distance !== null && <span className={styles.distance}>{Math.round(distance)} m away</span>}
        </span>
      </div>

      <span className={styles.status}>
        <StatusBadge status={report.status} />
      </span>
    </Link>
  )
}
