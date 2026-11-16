import styles from './ScreenPlaceholder.module.css'

// Temporary body for screens that are built in later sessions.
export default function ScreenPlaceholder({ title, note, children }) {
  return (
    <section className={styles.placeholder}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.note}>{note}</p>
      {children}
    </section>
  )
}
