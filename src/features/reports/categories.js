// Fault categories for a university campus. The id is what gets stored.
export const CATEGORIES = [
  { id: 'lighting', label: 'Lighting' },
  { id: 'furniture', label: 'Furniture & benches' },
  { id: 'paths', label: 'Paths & trip hazards' },
  { id: 'litter', label: 'Litter & fly-tipping' },
  { id: 'graffiti', label: 'Graffiti & vandalism' },
  { id: 'signage', label: 'Signage' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'bike_parking', label: 'Bike parking' },
  { id: 'other', label: 'Other' },
]

// In the order a report moves through them.
export const STATUSES = [
  { id: 'new', label: 'New' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'resolved', label: 'Resolved' },
]

export function getCategoryLabel(id) {
  return CATEGORIES.find((category) => category.id === id)?.label ?? 'Unknown'
}

export function getStatusLabel(id) {
  return STATUSES.find((status) => status.id === id)?.label ?? 'Unknown'
}
