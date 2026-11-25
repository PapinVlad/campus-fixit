import {
  Accessibility,
  Armchair,
  Bike,
  CircleCheck,
  CircleDot,
  CircleHelp,
  Footprints,
  Lightbulb,
  Signpost,
  SprayCan,
  Trash2,
  Wrench,
} from 'lucide-react'
import styles from './CategoryIcon.module.css'

// Each category has its own icon shape AND colour, so the two never have to
// be told apart by colour alone. Used on the map pins, chips, list, Queue,
// form and filters. (The ids and labels stay in categories.js, which also
// serves non-React code.)
export const CATEGORY_ICONS = {
  lighting: Lightbulb,
  furniture: Armchair,
  paths: Footprints,
  litter: Trash2,
  graffiti: SprayCan,
  signage: Signpost,
  accessibility: Accessibility,
  bike_parking: Bike,
  other: CircleHelp,
}

export const STATUS_ICONS = {
  new: CircleDot,
  in_progress: Wrench,
  resolved: CircleCheck,
}

// A white icon on a square in the category colour. Decorative: the label
// next to it (or the pin's title) names the category.
export default function CategoryIcon({ category, size = 'md' }) {
  const Icon = CATEGORY_ICONS[category] ?? CircleHelp
  return (
    <span className={`${styles.tile} ${styles[size]}`} data-category={category} aria-hidden="true">
      <Icon strokeWidth={2.25} />
    </span>
  )
}
