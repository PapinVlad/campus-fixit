import { Contact } from 'lucide-react'
import { useEffect, useState } from 'react'
import BottomSheet from '../../components/BottomSheet.jsx'
import { deleteRecipient, saveRecipient } from '../../db/recipientsRepository.js'
import { useContactPicker } from '../../hooks/useContactPicker.js'
import controls from '../../styles/controls.module.css'
import { getCategoryLabel } from '../reports/categories.js'
import styles from './RecipientEditor.module.css'

function validate({ name, email, tel }) {
  const errors = {}
  if (!name) errors.name = 'Enter a name.'
  if (!email && !tel) errors.contact = 'Enter an e-mail address or a phone number.'
  // Only a rough check: something@something.something
  if (email && !/^\S+@\S+\.\S+$/.test(email)) errors.email = 'This e-mail address looks wrong.'
  return errors
}

// The sheet for one category's recipient. Rendered with a `key` per category
// by the settings screen, so the fields start fresh every time it opens.
// The contact picker fills the same three fields the user can type into:
// typing is the fallback where the picker does not exist.
export default function RecipientEditor({ category, recipient, onClose }) {
  const contactPicker = useContactPicker()
  const [name, setName] = useState(recipient?.name ?? '')
  const [email, setEmail] = useState(recipient?.email ?? '')
  const [tel, setTel] = useState(recipient?.tel ?? '')
  const [errors, setErrors] = useState({})
  const [pickerNote, setPickerNote] = useState(null)
  const [saveFailed, setSaveFailed] = useState(false)

  // TEMPORARY diagnostics (S6 Samsung bug): does the sheet unmount or close
  // while the picker has the page in the background?
  useEffect(() => {
    console.info('[contacts] recipient editor mounted for', category)
    function handleVisibility() {
      console.info('[contacts] page visibility:', document.visibilityState)
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      console.info('[contacts] recipient editor unmounted for', category)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [category])

  function handleSheetClose() {
    console.info('[contacts] sheet closed (dialog close event)')
    onClose()
  }

  // Called straight from the click: the picker needs the user gesture.
  async function handlePickContact() {
    setPickerNote(null)
    let contact
    try {
      contact = await contactPicker.pick()
    } catch (error) {
      console.info('[contacts] pick failed:', error.name, error.message)
      // The browser's own reason, so a failure on a phone can be reported.
      setPickerNote(`Your contacts could not be opened (${error.name}: ${error.message}). Type the details below.`)
      return
    }
    if (!contact) {
      // The API gives the same empty answer for "closed" and for "Android does
      // not let Chrome read the contacts" (Chrome's own app permission, not a
      // site permission), so both ways out are named.
      setPickerNote(
        'No contact came back from the picker. If you did choose one, Android is probably not letting Chrome read your contacts: Settings → Apps → Chrome → Permissions → Contacts → Allow, then try again. Or type the details below.',
      )
      return
    }
    console.info('[contacts] filling the form with', JSON.stringify(contact))
    setName(contact.name)
    setEmail(contact.email)
    setTel(contact.tel)
    setErrors({})
    if (!contact.name && !contact.email && !contact.tel) {
      setPickerNote('The picker returned this contact without a name, e-mail or phone. Type the details below.')
    } else if (!contact.email && !contact.tel) {
      setPickerNote('This contact has no e-mail address or phone number. Add one below.')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const values = { name: name.trim(), email: email.trim(), tel: tel.trim() }
    const foundErrors = validate(values)
    setErrors(foundErrors)
    if (Object.keys(foundErrors).length > 0) return

    try {
      await saveRecipient(category, values)
      onClose()
    } catch {
      setSaveFailed(true)
    }
  }

  async function handleRemove() {
    try {
      await deleteRecipient(category)
      onClose()
    } catch {
      setSaveFailed(true)
    }
  }

  return (
    <BottomSheet open title={`Recipient for ${getCategoryLabel(category)}`} onClose={handleSheetClose}>
      {contactPicker.supported ? (
        <button type="button" className={controls.button} onClick={handlePickContact}>
          <Contact aria-hidden="true" size={20} />
          Choose from contacts
        </button>
      ) : (
        <p className={styles.note}>
          This browser cannot open your contacts (that works in Chrome on Android), so type the
          details here.
        </p>
      )}

      {pickerNote && (
        <p className={styles.note} role="status">
          {pickerNote}
        </p>
      )}

      {/* noValidate: our own messages are shown instead of the browser bubbles. */}
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={controls.field}>
          <label className={controls.label} htmlFor="recipient-name">
            Name
          </label>
          <input
            id="recipient-name"
            type="text"
            className={controls.input}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'recipient-name-error' : undefined}
          />
          {errors.name && (
            <p id="recipient-name-error" className={controls.error}>
              {errors.name}
            </p>
          )}
        </div>

        <div className={controls.field}>
          <label className={controls.label} htmlFor="recipient-email">
            E-mail
          </label>
          <input
            id="recipient-email"
            type="email"
            spellCheck={false}
            inputMode="email"
            className={controls.input}
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'recipient-email-error' : undefined}
          />
          {errors.email && (
            <p id="recipient-email-error" className={controls.error}>
              {errors.email}
            </p>
          )}
        </div>

        <div className={controls.field}>
          <label className={controls.label} htmlFor="recipient-tel">
            Phone
          </label>
          <input
            id="recipient-tel"
            type="tel"
            inputMode="tel"
            className={controls.input}
            autoComplete="off"
            value={tel}
            onChange={(event) => setTel(event.target.value)}
          />
        </div>

        {errors.contact && (
          <p className={controls.error} role="alert">
            {errors.contact}
          </p>
        )}

        {saveFailed && (
          <p className={controls.error} role="alert">
            The recipient could not be saved. Try again.
          </p>
        )}

        <div className={styles.actions}>
          <button type="button" className={controls.button} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={controls.primary}>
            Save
          </button>
        </div>

        {recipient && (
          <button type="button" className={controls.danger} onClick={handleRemove}>
            Remove recipient
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
