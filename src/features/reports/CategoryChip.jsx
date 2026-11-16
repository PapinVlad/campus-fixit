import styles from './Badge.module.css'
import { getCategoryLabel } from './categories.js'

// The dot has the same colour as this category's pin on the map.
export default function CategoryChip({ category }) {
  return (
    <span className={`${styles.badge} ${styles.category}`} data-category={category}>
      <span className={styles.dot} aria-hidden="true" />
      {getCategoryLabel(category)}
    </span>
  )
}
