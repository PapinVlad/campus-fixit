import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { fakeSupabase, setFakeProfile, TEST_PROFILE } from '../../test/mockSupabase.js'
import AuthProvider from '../auth/AuthProvider.jsx'
import AccountSection from './AccountSection.jsx'

afterEach(() => {
  cleanup()
})

function renderSection() {
  return render(
    <AuthProvider>
      <AccountSection />
    </AuthProvider>,
  )
}

describe('AccountSection', () => {
  it('shows the name, email and role from the profile', async () => {
    renderSection()

    expect(await screen.findByText('Test Student')).toBeInTheDocument()
    expect(screen.getByText(TEST_PROFILE.email)).toBeInTheDocument()
    expect(screen.getByText('Reporter')).toBeInTheDocument()
  })

  it('shows the Estates role', async () => {
    setFakeProfile({ ...TEST_PROFILE, role: 'estates' })
    renderSection()

    expect(await screen.findByText('Estates team')).toBeInTheDocument()
  })

  it('offline (no profile yet): still shows the email, the role "when online"', async () => {
    setFakeProfile(null, { message: 'Failed to fetch' })
    renderSection()
    await act(async () => {})

    expect(screen.getByText(TEST_PROFILE.email)).toBeInTheDocument()
    expect(screen.getByText('Shown when online')).toBeInTheDocument()
  })

  // jsdom does not hide a closed <dialog>, so its "Sign out" button is found
  // too; the first one is the button in the section.
  async function clickSignOut(user) {
    const [sectionButton] = await screen.findAllByRole('button', { name: 'Sign out' })
    await user.click(sectionButton)
  }

  it('signs out this device after a confirmation', async () => {
    const user = userEvent.setup()
    renderSection()

    await clickSignOut(user)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Sign out?')
    expect(dialog).toHaveTextContent(/stay here/)

    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))

    expect(fakeSupabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    // Signed out: nothing left to show.
    expect(screen.queryByRole('heading', { name: 'Account' })).toBeNull()
  })

  it('Cancel keeps the user signed in', async () => {
    const user = userEvent.setup()
    renderSection()

    await clickSignOut(user)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(fakeSupabase.auth.signOut).not.toHaveBeenCalled()
  })
})
