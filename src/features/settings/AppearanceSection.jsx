import { useTheme } from '../../hooks/useTheme.js'
import controls from '../../styles/controls.module.css'
import styles from './SettingsScreen.module.css'

const OPTIONS = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

// Light, dark, or whatever the phone uses. Light is easiest to read in
// sunlight; dark is easier on the eyes at night.
export default function AppearanceSection() {
  const { theme, setTheme } = useTheme()

  return (
    <section className={styles.section}>
      <h2 className={styles.subheading} id="appearance-heading">
        Appearance
      </h2>
      <div className={controls.segmented} role="radiogroup" aria-labelledby="appearance-heading">
        {OPTIONS.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name="theme"
              value={option.id}
              checked={theme === option.id}
              onChange={() => setTheme(option.id)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </section>
  )
}
