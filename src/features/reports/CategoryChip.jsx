import styles from './Badge.module.css'
import { getCategoryLabel } from './categories.js'

export default function CategoryChip({ category }) {
  return <span className={`${styles.badge} ${styles.category}`}>{getCategoryLabel(category)}</span>
}
