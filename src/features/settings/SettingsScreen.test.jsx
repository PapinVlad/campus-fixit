import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/db.js'
import { getRecipient, saveRecipient } from '../../db/recipientsRepository.js'
import { setFakeProfile, signInAsEstates, TEST_PROFILE } from '../../test/mockSupabase.js'
import AuthProvider from '../auth/AuthProvider.jsx'
import SettingsScreen from './SettingsScreen.jsx'

// The contractor list is for the Estates team only.
function renderSettings() {
  return render(
    <AuthProvider>
      <SettingsScreen />
    </AuthProvider>,
  )
}

function mockContacts(select) {
  Object.defineProperty(navigator, 'contacts', { configurable: true, value: { select } })
  window.ContactsManager = function ContactsManager() {}
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await signInAsEstates()
})

afterEach(() => {
  cleanup()
  delete navigator.contacts
  delete window.ContactsManager
})

async function openEditor(user, categoryLabel) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${categoryLabel}:`) }))
  return screen.getByRole('dialog', { name: `Recipient for ${categoryLabel}` })
}

describe('Settings: recipients', () => {
  it('lists every category as "Not set" at first', async () => {
    renderSettings()

    expect(await screen.findAllByText('Not set')).toHaveLength(9)
  })

  it('saves a recipient typed by hand (the fallback without a contact picker)', async () => {
    const user = userEvent.setup()
    renderSettings()
    const editor = await openEditor(user, 'Lighting')

    // jsdom has no Contact Picker.
    expect(within(editor).queryByRole('button', { name: 'Choose from contacts' })).toBeNull()
    expect(within(editor).getByText(/cannot open your contacts/)).toBeInTheDocument()

    await user.type(within(editor).getByLabelText('Name'), 'Estates Helpdesk')
    await user.type(within(editor).getByLabelText('E-mail'), 'estates@example.com')
    await user.click(within(editor).getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Estates Helpdesk')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await getRecipient('lighting')).toMatchObject({
      name: 'Estates Helpdesk',
      email: 'estates@example.com',
      tel: '',
    })
  })

  it('does not save without a name and a way to reach the person', async () => {
    const user = userEvent.setup()
    renderSettings()
    const editor = await openEditor(user, 'Lighting')

    await user.click(within(editor).getByRole('button', { name: 'Save' }))

    expect(within(editor).getByText('Enter a name.')).toBeInTheDocument()
    expect(within(editor).getByText('Enter an e-mail address or a phone number.')).toBeInTheDocument()
    expect(await db.recipients.count()).toBe(0)
  })

  it('rejects an e-mail address without an @', async () => {
    const user = userEvent.setup()
    renderSettings()
    const editor = await openEditor(user, 'Lighting')

    await user.type(within(editor).getByLabelText('Name'), 'Estates')
    await user.type(within(editor).getByLabelText('E-mail'), 'estates.example.com')
    await user.click(within(editor).getByRole('button', { name: 'Save' }))

    expect(within(editor).getByText('This e-mail address looks wrong.')).toBeInTheDocument()
    expect(await db.recipients.count()).toBe(0)
  })

  it('fills the fields from the contact picker, opened by the click', async () => {
    const user = userEvent.setup()
    const select = vi
      .fn()
      .mockResolvedValue([{ name: ['Janitor'], email: [], tel: ['+44 141 000 0000'] }])
    mockContacts(select)
    renderSettings()
    const editor = await openEditor(user, 'Litter & fly-tipping')

    // Opening the sheet must not open the picker by itself.
    expect(select).not.toHaveBeenCalled()

    await user.click(within(editor).getByRole('button', { name: 'Choose from contacts' }))

    expect(await within(editor).findByDisplayValue('Janitor')).toBeInTheDocument()
    expect(within(editor).getByLabelText('Phone')).toHaveValue('+44 141 000 0000')

    await user.click(within(editor).getByRole('button', { name: 'Save' }))
    await waitFor(async () =>
      expect(await getRecipient('litter')).toMatchObject({ name: 'Janitor', tel: '+44 141 000 0000' }),
    )
  })

  it('keeps the form usable when the picker is closed without a contact', async () => {
    const user = userEvent.setup()
    mockContacts(vi.fn().mockResolvedValue([]))
    renderSettings()
    const editor = await openEditor(user, 'Lighting')

    await user.click(within(editor).getByRole('button', { name: 'Choose from contacts' }))

    expect(await within(editor).findByText(/No contact came back from the picker/)).toBeInTheDocument()
  })

  it('says so when the picker cannot be opened', async () => {
    const user = userEvent.setup()
    mockContacts(vi.fn().mockRejectedValue(new Error('SecurityError')))
    renderSettings()
    const editor = await openEditor(user, 'Lighting')

    await user.click(within(editor).getByRole('button', { name: 'Choose from contacts' }))

    expect(await within(editor).findByText(/contacts could not be opened/)).toBeInTheDocument()
  })

  it('edits and removes an existing recipient', async () => {
    const user = userEvent.setup()
    await saveRecipient('lighting', { name: 'Estates', email: 'estates@example.com' })
    renderSettings()
    const editor = await openEditor(user, 'Lighting')
    expect(within(editor).getByLabelText('Name')).toHaveValue('Estates')

    await user.click(within(editor).getByRole('button', { name: 'Remove recipient' }))

    await waitFor(async () => expect(await getRecipient('lighting')).toBeUndefined())
    expect(await screen.findAllByText('Not set')).toHaveLength(9)
  })
})

describe('Settings for a reporter', () => {
  it('has no contractor list', async () => {
    // Both the server's answer and the copy on the device say "reporter".
    setFakeProfile(TEST_PROFILE)
    await db.profiles.update('user-1', { role: 'reporter' })
    renderSettings()

    expect(await screen.findByText('Reporter')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Contractor for each category' })).toBeNull()
  })
})
