import { Link, useParams } from 'react-router'
import ScreenPlaceholder from '../../components/ScreenPlaceholder.jsx'

export default function ReportDetailScreen() {
  const { id } = useParams()

  return (
    <ScreenPlaceholder
      title={`Report #${id}`}
      note="Photos, metadata, status and actions will appear here (session S1)."
    >
      <Link to="/reports">Back to reports</Link>
    </ScreenPlaceholder>
  )
}
