import { CATEGORY_ICONS } from '../reports/CategoryIcon.jsx'

// Leaflet pins are plain HTML strings, so they cannot contain React
// components. Instead every category icon is drawn once here, hidden, as an
// SVG <symbol>; a pin shows it with <use href="#pin-icon-lighting">.
// Same Lucide icons as everywhere else in the app.
export default function PinIconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      {Object.entries(CATEGORY_ICONS).map(([category, Icon]) => (
        <symbol key={category} id={`pin-icon-${category}`} viewBox="0 0 24 24">
          <Icon strokeWidth={2.5} />
        </symbol>
      ))}
    </svg>
  )
}
