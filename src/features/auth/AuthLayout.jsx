import styles from './AuthScreen.module.css'

// The full-screen card used by every screen shown before the app itself:
// sign in, new password, "not allowed", "checking your account".
export default function AuthLayout({ title, children }) {
  return (
    <main className={styles.screen}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <img src="/logo.svg" alt="" width="48" height="48" />
          <p className={styles.appName}>Campus FixIt</p>
        </div>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
    </main>
  )
}
