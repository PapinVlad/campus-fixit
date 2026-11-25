import styles from './AuthScreen.module.css'

// The full-screen layout used by every screen shown before the app itself:
// sign in, new password, "not allowed", "checking your account".
// A slate band with the app name, then the form on a plain surface.
export default function AuthLayout({ title, children }) {
  return (
    <main className={styles.screen}>
      <header className={styles.band}>
        <div className={styles.bandInner}>
          <img src="/logo.svg" alt="" width="44" height="44" />
          <p className={styles.appName}>Campus FixIt</p>
          <p className={styles.tagline}>Report a fault on the UWS campus in under a minute.</p>
        </div>
      </header>

      <div className={styles.card}>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
    </main>
  )
}
