import { useCallback, useEffect, useRef } from 'react'

const WANTED = ['name', 'email', 'tel']

// Contact Picker API: Chrome on Android only (not desktop, not iOS Safari).
export function isContactPickerSupported() {
  return 'contacts' in navigator && 'ContactsManager' in window
}

// Lets the user choose one contact from the phone's address book.
// pick() MUST be called from a click handler: the browser only opens the
// picker in response to a user gesture and rejects the call otherwise. So
// nothing is awaited before select(): getProperties() is asked on mount.
// The page never sees the address book, only the one contact the user chose
// and only the fields asked for.
// pick() resolves to { name, email, tel }, or to null when the picker
// returned no contact. It rejects when the picker could not be opened, so the
// caller can tell "cancelled" from "failed".
export function useContactPicker() {
  const supported = isContactPickerSupported()
  // The fields this phone's picker can return, e.g. ['name', 'email', 'tel'].
  const availableRef = useRef(null)

  useEffect(() => {
    if (!supported || typeof navigator.contacts.getProperties !== 'function') return
    // If this fails, pick() simply asks for all the wanted fields.
    navigator.contacts.getProperties().then(
      (properties) => {
        availableRef.current = properties
      },
      () => {},
    )
  }, [supported])

  const pick = useCallback(async () => {
    if (!isContactPickerSupported()) return null

    // Asking for a field the picker does not support makes select() fail,
    // so only the wanted fields this phone offers are requested.
    const available = availableRef.current
    const requested = available ? WANTED.filter((field) => available.includes(field)) : WANTED
    if (requested.length === 0) {
      throw new Error(`This phone's contact picker offers none of: ${WANTED.join(', ')}`)
    }

    const contacts = await navigator.contacts.select(requested, { multiple: false })
    if (!contacts || contacts.length === 0) return null // no contact came back

    // Every field is an array, because a contact can have several
    // e-mail addresses and numbers. The first one is used.
    const [contact] = contacts
    return {
      name: contact.name?.[0] ?? '',
      email: contact.email?.[0] ?? '',
      tel: contact.tel?.[0] ?? '',
    }
  }, [])

  return { supported, pick }
}
