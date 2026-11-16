import { CATEGORIES, STATUSES } from '../reports/categories.js'
import styles from './MapFilters.module.css'

const CATEGORY_FILTERS = [{ id: '', label: 'All categories' }, ...CATEGORIES]
const STATUS_FILTERS = [{ id: '', label: 'Any status' }, ...STATUSES]

// Two rows of chips over the map. Each row scrolls sideways.
// The dot on a category chip has the colour of that category's pins,
// so the row is also the legend of the map.
export default function MapFilters({ category, status, onCategoryChange, onStatusChange }) {
  return (
    <div className={styles.filters}>
      <div className={styles.row} role="group" aria-label="Filter by category">
        {CATEGORY_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.chip}
            aria-pressed={category === item.id}
            onClick={() => onCategoryChange(item.id)}
          >
            {item.id && <span className={styles.dot} data-category={item.id} aria-hidden="true" />}
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.row} role="group" aria-label="Filter by status">
        {STATUS_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.chip}
            aria-pressed={status === item.id}
            onClick={() => onStatusChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}
