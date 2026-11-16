import { X } from 'lucide-react'
import { Link } from 'react-router'
import styles from './CaptureScreen.module.css'

// Full-screen route without the bottom navigation: the viewfinder needs the whole screen.
export default function CaptureScreen() {
  return (
    <main className={styles.screen}>
      <Link to="/" className={styles.close} aria-label="Close camera">
        <X aria-hidden="true" size={24} />
      </Link>
      <h1 className={styles.title}>New report</h1>
      <p className={styles.note}>
        The evidence camera with heading, tilt and GPS will appear here (session S2).
      </p>
    </main>
  )
}
