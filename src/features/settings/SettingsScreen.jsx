import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useRecipients } from '../../hooks/useRecipients.js'
import { useRole } from '../../hooks/useRole.js'
import controls from '../../styles/controls.module.css'
import CategoryChip from '../reports/CategoryChip.jsx'
import { CATEGORIES, getCategoryLabel } from '../reports/categories.js'
import AccountSection from './AccountSection.jsx'
import AppearanceSection from './AppearanceSection.jsx'
import RecipientEditor from './RecipientEditor.jsx'
import styles from './SettingsScreen.module.css'
import StorageSection from './StorageSection.jsx'
import SyncSection from './SyncSection.jsx'

export default function SettingsScreen() {
  const { recipients, loading } = useRecipients()
  // Contractors per category are the Estates team's business ("Forward to
  // contractor"); reporters do not see this section.
  const isEstates = useRole() === 'estates'
  // The category whose recipient is being edited, or null.
  const [editingCategory, setEditingCategory] = useState(null)

  return (
    <section className={styles.screen}>
      <h1 className={controls.screenTitle}>Settings</h1>

      <AccountSection />

      <SyncSection />

      {isEstates && (
        <section className={styles.section}>
          <h2 className={styles.subheading}>Contractor for each category</h2>
          <p className={styles.intro}>
            Choose who fixes each kind of fault. “Forward to contractor” on a report uses this
            contact.
          </p>

          {!loading && (
            <ul className={styles.list}>
              {CATEGORIES.map((category) => {
                const recipient = recipients[category.id]

                return (
                  <li key={category.id}>
                    <button
                      type="button"
                      className={styles.row}
                      aria-label={`${getCategoryLabel(category.id)}: ${
                        recipient ? recipient.name : 'no recipient'
                      }. Edit`}
                      onClick={() => setEditingCategory(category.id)}
                    >
                      <span className={styles.rowText}>
                        <CategoryChip category={category.id} />
                        {recipient ? (
                          <>
                            <span className={styles.name}>{recipient.name}</span>
                            <span className={styles.contact}>
                              {[recipient.email, recipient.tel].filter(Boolean).join(' · ')}
                            </span>
                          </>
                        ) : (
                          <span className={styles.contact}>Not set</span>
                        )}
                      </span>
                      <ChevronRight aria-hidden="true" size={20} />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <AppearanceSection />

      <StorageSection />

      {/* key: a fresh editor (empty or pre-filled fields) for each category */}
      {editingCategory && (
        <RecipientEditor
          key={editingCategory}
          category={editingCategory}
          recipient={recipients[editingCategory] ?? null}
          onClose={() => setEditingCategory(null)}
        />
      )}
    </section>
  )
}
