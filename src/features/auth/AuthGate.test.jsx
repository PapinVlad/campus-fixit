import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import {
  emitAuthEvent,
  fakeSupabase,
  setFakeProfile,
  setFakeSession,
  TEST_USER,
} from '../../test/mockSupabase.js'
import { AuthContext } from './authContext.js'
import AuthGate from './AuthGate.jsx'
import AuthProvider from './AuthProvider.jsx'

afterEach(() => {
  cleanup()
})

// The real AuthProvider with the fake Supabase client from setup.js.
function renderGate({ online = true } = {}) {
  return render(
    <AuthProvider>
      <AuthGate online={online}>
        <p>The app</p>
      </AuthGate>
    </AuthProvider>,
  )
}

describe('AuthGate with AuthProvider', () => {
  it('shows the app when a session was saved on the device', async () => {
    renderGate()

    expect(screen.getByText('The app')).toBeInTheDocument()
    // The profile is loaded for the signed-in user.
    expect(fakeSupabase.from).toHaveBeenCalledWith('profiles')
  })

  it('shows the sign-in screen when nobody is signed in', () => {
    setFakeSession(null)
    renderGate()

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('The app')).toBeNull()
  })

  it('switches to the app when the user signs in, and back when they sign out', async () => {
    setFakeSession(null)
    renderGate()

    act(() => emitAuthEvent('SIGNED_IN', { user: TEST_USER }))
    expect(screen.getByText('The app')).toBeInTheDocument()

    act(() => emitAuthEvent('SIGNED_OUT', null))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('offline without a session: says a connection is needed and disables Sign in', () => {
    setFakeSession(null)
    renderGate({ online: false })

    expect(screen.getByText(/You are offline/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
  })

  it('offline with a saved session: the app still opens (the profile cannot load)', async () => {
    setFakeProfile(null, { message: 'Failed to fetch' })
    renderGate({ online: false })

    // Give the failed profile request time to settle.
    await act(async () => {})
    expect(screen.getByText('The app')).toBeInTheDocument()
  })

  it('blocks an account whose profile the server hides (email not allowed)', async () => {
    setFakeProfile(null)
    renderGate()

    expect(
      await screen.findByRole('heading', { name: 'This account cannot use Campus FixIt' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('The app')).toBeNull()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }))
    expect(fakeSupabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('a reset link asks for a new password, then opens the app', async () => {
    const user = userEvent.setup()
    renderGate()

    act(() => emitAuthEvent('PASSWORD_RECOVERY'))
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()

    // A token refresh does not skip the form.
    act(() => emitAuthEvent('TOKEN_REFRESHED'))
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('New password'), 'correct-horse')
    await user.type(screen.getByLabelText('Repeat the new password'), 'correct-horse')
    await user.click(screen.getByRole('button', { name: 'Save password' }))

    expect(fakeSupabase.auth.updateUser).toHaveBeenCalledWith({ password: 'correct-horse' })
    expect(await screen.findByText('The app')).toBeInTheDocument()
  })

  it('new password: checks length and that both match', async () => {
    const user = userEvent.setup()
    renderGate()
    act(() => emitAuthEvent('PASSWORD_RECOVERY'))

    await user.type(screen.getByLabelText('New password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('New password'), '-but-longer')
    await user.type(screen.getByLabelText('Repeat the new password'), 'different')
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    expect(screen.getByText('The two passwords are not the same.')).toBeInTheDocument()
    expect(fakeSupabase.auth.updateUser).not.toHaveBeenCalled()
  })
})

describe('AuthGate states', () => {
  function renderWithStatus(status) {
    return render(
      <AuthContext value={{ status }}>
        <AuthGate online>
          <p>The app</p>
        </AuthGate>
      </AuthContext>,
    )
  }

  it('while the saved session is read: a status message, not the app', () => {
    renderWithStatus('loading')
    expect(screen.getByRole('heading', { name: 'Checking your account…' })).toBeInTheDocument()
    expect(screen.queryByText('The app')).toBeNull()
  })

  it('a build without Supabase settings explains itself instead of crashing', () => {
    renderWithStatus('not_configured')
    expect(screen.getByRole('heading', { name: 'App not configured' })).toBeInTheDocument()
  })
})
