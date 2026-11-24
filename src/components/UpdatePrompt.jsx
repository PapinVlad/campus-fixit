import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import controls from '../styles/controls.module.css'
import styles from './UpdatePrompt.module.css'

const HOUR = 60 * 60 * 1000

// Registers the service worker (vite-plugin-pwa, registerType 'prompt') and
// tells the user about it:
// - "Ready to work offline" once, after the first install;
// - "New version available" when a new build is waiting. It only takes over
//   when the user taps Reload, so a half-filled form is never lost.
export default function UpdatePrompt() {
  const [registration, setRegistration] = useState(null)
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, reg) {
      if (reg) setRegistration(reg)
    },
  })

  // An installed app can stay open for days: look for a new version every
  // hour while online. The browser also checks on every navigation.
  useEffect(() => {
    if (!registration) return undefined
    const id = setInterval(() => {
      if (navigator.onLine !== false) registration.update()
    }, HOUR)
    return () => clearInterval(id)
  }, [registration])

  if (needRefresh) {
    return (
      <div className={styles.prompt} role="status">
        <p className={styles.text}>New version available</p>
        <div className={styles.actions}>
          <button type="button" className={controls.button} onClick={() => setNeedRefresh(false)}>
            Later
          </button>
          <button type="button" className={controls.primary} onClick={() => updateServiceWorker(true)}>
            Reload
          </button>
        </div>
      </div>
    )
  }

  if (offlineReady) {
    return (
      <div className={styles.prompt} role="status">
        <p className={styles.text}>Ready to work offline</p>
        <div className={styles.actions}>
          <button type="button" className={controls.primary} onClick={() => setOfflineReady(false)}>
            OK
          </button>
        </div>
      </div>
    )
  }

  return null
}
