import controls from '../../styles/controls.module.css'
import { CATEGORIES } from '../reports/categories.js'
import CategoryIcon from '../reports/CategoryIcon.jsx'
import styles from './MapFilters.module.css'

const CATEGORY_FILTERS = [{ id: '', label: 'All categories' }, ...CATEGORIES]

// Two rows of chips over the map. Each row scrolls sideways.
// Row 1: categories. Each chip has the same icon and colour as that
// category's pins, so the row is also the legend of the map.
// Row 2: "Show resolved" (off: the map shows what still needs doing) and
// "My reports" (only the signed-in user's, which are ringed on the map).
export default function MapFilters({
  category,
  showResolved,
  mineOnly,
  onCategoryChange,
  onShowResolvedChange,
  onMineOnlyChange,
}) {
  return (
    <div className={styles.filters}>
      <div className={`${controls.chipRail} ${styles.row}`} role="group" aria-label="Filter by category">
        {CATEGORY_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${controls.chip} ${styles.chip}`}
            aria-pressed={category === item.id}
            onClick={() => onCategoryChange(item.id)}
          >
            {item.id && <CategoryIcon category={item.id} size="sm" />}
            {item.label}
          </button>
        ))}
      </div>

      <div className={`${controls.chipRail} ${styles.row}`} role="group" aria-label="Show">
        <button
          type="button"
          className={`${controls.chip} ${styles.chip}`}
          aria-pressed={showResolved}
          onClick={onShowResolvedChange}
        >
          Show resolved
        </button>
        <button
          type="button"
          className={`${controls.chip} ${styles.chip}`}
          aria-pressed={mineOnly}
          onClick={onMineOnlyChange}
        >
          My reports
        </button>
      </div>
    </div>
  )
}
