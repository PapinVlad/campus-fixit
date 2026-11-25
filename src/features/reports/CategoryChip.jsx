import styles from './Badge.module.css'
import { getCategoryLabel } from './categories.js'
import CategoryIcon from './CategoryIcon.jsx'

// Same icon and colour as this category's pin on the map.
export default function CategoryChip({ category }) {
  return (
    <span className={`${styles.badge} ${styles.category}`}>
      <CategoryIcon category={category} size="sm" />
      {getCategoryLabel(category)}
    </span>
  )
}
