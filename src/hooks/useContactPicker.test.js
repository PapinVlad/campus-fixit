import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useContactPicker } from './useContactPicker.js'

// The Contact Picker only exists in Chrome on Android, so tests install a fake.
function mockContacts(select, getProperties) {
  Object.defineProperty(navigator, 'contacts', { configurable: true, value: { select, getProperties } })
  window.ContactsManager = function ContactsManager() {}
}

afterEach(() => {
  delete navigator.contacts
  delete window.ContactsManager
})

// The hook logs temporary "[contacts]" diagnostics; keep the test output clean.
vi.spyOn(console, 'info').mockImplementation(() => {})

describe('useContactPicker', () => {
  it('is not supported in a browser without the API, and pick() gives null', async () => {
    const { result } = renderHook(() => useContactPicker())

    expect(result.current.supported).toBe(false)
    expect(await result.current.pick()).toBeNull()
  })

  it('asks for one contact with name, e-mail and phone', async () => {
    const select = vi.fn().mockResolvedValue([])
    mockContacts(select)
    const { result } = renderHook(() => useContactPicker())

    expect(result.current.supported).toBe(true)
    await result.current.pick()

    expect(select).toHaveBeenCalledWith(['name', 'email', 'tel'], { multiple: false })
  })

  it('returns the first value of each field', async () => {
    mockContacts(
      vi.fn().mockResolvedValue([
        {
          name: ['Estates Helpdesk'],
          email: ['estates@example.com', 'other@example.com'],
          tel: ['+44 141 000 0000'],
        },
      ]),
    )
    const { result } = renderHook(() => useContactPicker())

    expect(await result.current.pick()).toEqual({
      name: 'Estates Helpdesk',
      email: 'estates@example.com',
      tel: '+44 141 000 0000',
    })
  })

  it('uses empty strings for fields the contact does not have', async () => {
    mockContacts(vi.fn().mockResolvedValue([{ name: ['Janitor'], email: [], tel: [] }]))
    const { result } = renderHook(() => useContactPicker())

    expect(await result.current.pick()).toEqual({ name: 'Janitor', email: '', tel: '' })
  })

  it('returns null when the picker is closed without a contact', async () => {
    mockContacts(vi.fn().mockResolvedValue([]))
    const { result } = renderHook(() => useContactPicker())

    expect(await result.current.pick()).toBeNull()
  })

  it('rejects when the browser refuses to open the picker, so it is not mistaken for a cancel', async () => {
    mockContacts(vi.fn().mockRejectedValue(new TypeError('Needs a user gesture')))
    const { result } = renderHook(() => useContactPicker())

    await expect(result.current.pick()).rejects.toThrow('Needs a user gesture')
  })

  it('only asks for the fields the picker on this phone offers (getProperties)', async () => {
    const select = vi.fn().mockResolvedValue([])
    const getProperties = vi.fn().mockResolvedValue(['name', 'tel', 'icon'])
    mockContacts(select, getProperties)
    const { result } = renderHook(() => useContactPicker())
    await waitFor(() => expect(getProperties).toHaveBeenCalled())
    await Promise.resolve()

    await result.current.pick()

    expect(select).toHaveBeenCalledWith(['name', 'tel'], { multiple: false })
  })
})
