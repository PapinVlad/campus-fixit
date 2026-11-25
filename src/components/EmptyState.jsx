import styles from './EmptyState.module.css'

// What a screen shows when there is nothing to list: an icon, one sentence
// that says what to do, and at most one action (a link or a button).
export default function EmptyState({ icon: Icon, title, children, action = null }) {
  return (
    <div className={styles.empty}>
      {Icon && (
        <span className={styles.icon} aria-hidden="true">
          <Icon size={28} />
        </span>
      )}
      <h2 className={styles.title}>{title}</h2>
      {children && <p className={styles.text}>{children}</p>}
      {action}
    </div>
  )
}
