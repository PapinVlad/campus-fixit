import { useCallback } from 'react'

// Contact Picker API: Chrome on Android only (not desktop, not iOS Safari).
export function isContactPickerSupported() {
  return 'contacts' in navigator && 'ContactsManager' in window
}

// Lets the user choose one contact from the phone's address book.
// pick() MUST be called from a click handler: the browser only opens the
// picker in response to a user gesture and rejects the call otherwise.
// The page never sees the address book, only the one contact the user chose
// and only the three fields asked for.
// pick() resolves to { name, email, tel }, or to null when the picker was
// closed without a contact. It rejects when the picker could not be opened
// (for example when it was not called from a click), so the caller can tell
// "cancelled" from "failed".
export function useContactPicker() {
  const supported = isContactPickerSupported()

  const pick = useCallback(async () => {
    if (!isContactPickerSupported()) return null

    const contacts = await navigator.contacts.select(['name', 'email', 'tel'], {
      multiple: false,
    })
    if (contacts.length === 0) return null // the picker was closed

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
