import { ChevronRight, ImageOff, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import BlobImage from '../../components/BlobImage.jsx'
import { formatRelativeTime } from '../../lib/formatTime.js'
import CategoryChip from '../reports/CategoryChip.jsx'
import StatusBadge from '../reports/StatusBadge.jsx'
import styles from './ReportPreviewSheet.module.css'

// The card that slides up from the bottom of the map when a pin is tapped.
// The map stays usable behind it; the card links to the full report.
export default function ReportPreviewSheet({ report, onClose }) {
  const linkRef = useRef(null)

  // Move the keyboard focus into the card, so a keyboard or screen-reader
  // user lands on the report that was just opened.
  useEffect(() => {
    linkRef.current.focus()
  }, [report.id])

  return (
    <section className={styles.sheet} aria-label="Selected report">
      <Link ref={linkRef} to={`/reports/${report.id}`} className={styles.link}>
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
          </div>
          <span className={styles.more}>
            <span className={styles.time}>{formatRelativeTime(report.createdAt)}</span>
            <span className={styles.open}>
              Open report
              <ChevronRight aria-hidden="true" size={18} />
            </span>
          </span>
        </div>
      </Link>

      <button type="button" className={styles.close} aria-label="Close preview" onClick={onClose}>
        <X aria-hidden="true" size={20} />
      </button>
    </section>
  )
}
