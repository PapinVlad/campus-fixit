import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useRecipients } from '../../hooks/useRecipients.js'
import CategoryChip from '../reports/CategoryChip.jsx'
import { CATEGORIES, getCategoryLabel } from '../reports/categories.js'
import AccountSection from './AccountSection.jsx'
import RecipientEditor from './RecipientEditor.jsx'
import styles from './SettingsScreen.module.css'
import StorageSection from './StorageSection.jsx'
import SyncSection from './SyncSection.jsx'

export default function SettingsScreen() {
  const { recipients, loading } = useRecipients()
  // The category whose recipient is being edited, or null.
  const [editingCategory, setEditingCategory] = useState(null)

  return (
    <section className={styles.screen}>
      <h1 className={styles.heading}>Settings</h1>

      <AccountSection />

      <SyncSection />

      <section className={styles.section}>
        <h2 className={styles.subheading}>Who gets each category</h2>
        <p className={styles.intro}>
          Choose the person responsible for each kind of fault. “Send to responsible” on a report
          uses this contact.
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
