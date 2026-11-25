import styles from './Skeleton.module.css'

// Grey placeholder rows in the shape of the list that is loading, so the
// screen does not jump when the data arrives. Hidden from screen readers;
// the `label` is announced instead.
export default function Skeleton({ rows = 4, label = 'Loading…' }) {
  return (
    <div className={styles.skeleton} role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.row} aria-hidden="true">
          <span className={styles.thumb} />
          <span className={styles.lines}>
            <span className={styles.line} />
            <span className={`${styles.line} ${styles.short}`} />
          </span>
        </div>
      ))}
    </div>
  )
}
