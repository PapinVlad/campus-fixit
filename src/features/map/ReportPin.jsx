import L from 'leaflet'
import { useMemo } from 'react'
import { Marker } from 'react-leaflet'
import { getCategoryLabel, getStatusLabel } from '../reports/categories.js'
import { CATEGORY_ICONS } from '../reports/CategoryIcon.jsx'
import styles from './ReportPin.module.css'

const HIT_SIZE = 44 // px: the tappable square around the visible dot

// One report on the map. The pin is a piece of HTML (Leaflet "divIcon")
// instead of the default marker image, so CSS can colour it:
// icon + fill = category (icon from PinIconSprite), outline = status
// (solid / dashed / teal with a tick), an extra ring = one of the signed-in
// user's own reports.
export default function ReportPin({ report, selected, mine = false, onSelect }) {
  // A new icon object makes Leaflet rebuild the marker's HTML, so it is only
  // created again when something visible has changed.
  const icon = useMemo(() => {
    // A category this version does not know (e.g. from an old backup) gets
    // the "other" icon, like CategoryIcon does, instead of an empty pin.
    const iconId = CATEGORY_ICONS[report.category] ? report.category : 'other'
    return L.divIcon({
      className: styles.hitArea,
      html: `<span class="${styles.pin}" data-category="${report.category}" data-status="${report.status}" data-selected="${selected}" data-mine="${mine}"><svg class="${styles.icon}" aria-hidden="true"><use href="#pin-icon-${iconId}"></use></svg></span>`,
      iconSize: [HIT_SIZE, HIT_SIZE],
      iconAnchor: [HIT_SIZE / 2, HIT_SIZE / 2],
    })
  }, [report.category, report.status, selected, mine])

  return (
    <Marker
      position={[report.lat, report.lng]}
      icon={icon}
      // Leaflet makes the marker a focusable button; the title is its name.
      title={`${report.title} (${getCategoryLabel(report.category)}, ${getStatusLabel(report.status)}${mine ? ', your report' : ''})`}
      zIndexOffset={selected ? 1000 : 0}
      eventHandlers={{ click: () => onSelect(report.id) }}
    />
  )
}
