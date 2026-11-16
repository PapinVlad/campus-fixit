import { Link } from 'react-router'
import ScreenPlaceholder from '../../components/ScreenPlaceholder.jsx'

export default function ReportListScreen() {
  return (
    <ScreenPlaceholder
      title="Reports"
      note="Report cards with search and filters will appear here (session S1)."
    >
      <Link to="/reports/1">Open example report</Link>
    </ScreenPlaceholder>
  )
}
