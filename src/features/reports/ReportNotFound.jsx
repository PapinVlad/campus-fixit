import { Link } from 'react-router'
import controls from '../../styles/controls.module.css'
import styles from './ReportNotFound.module.css'

// Shown for a link to a report that was deleted or never existed.
export default function ReportNotFound() {
  return (
    <section className={styles.screen}>
      <h1 className={styles.heading}>Report not found</h1>
      <p className={styles.note}>It may have been deleted.</p>
      <Link to="/reports" className={controls.button}>
        Back to reports
      </Link>
    </section>
  )
}
