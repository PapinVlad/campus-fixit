import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { fakeSupabase } from '../../test/mockSupabase.js'
import AuthScreen from './AuthScreen.jsx'

afterEach(() => {
  cleanup()
})

function renderScreen() {
  const user = userEvent.setup()
  render(<AuthScreen online />)
  return user
}

describe('AuthScreen: sign in', () => {
  it('asks for an email and a password before calling the server', async () => {
    const user = renderScreen()

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByLabelText('UWS email')).toHaveAttribute('aria-invalid', 'true')
    expect(fakeSupabase.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('signs in with the trimmed email and the password', async () => {
    const user = renderScreen()

    await user.type(screen.getByLabelText('UWS email'), '  student@studentmail.uws.ac.uk ')
    await user.type(screen.getByLabelText('Password'), 'secret-pass')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(fakeSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'student@studentmail.uws.ac.uk',
      password: 'secret-pass',
    })
  })

  it('shows a wrong password as one clear sentence', async () => {
    fakeSupabase.auth.signInWithPassword.mockResolvedValueOnce({
      data: {},
      error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
    })
    const user = renderScreen()

    await user.type(screen.getByLabelText('UWS email'), 'student@studentmail.uws.ac.uk')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The email or password is not right.',
    )
  })
})

describe('AuthScreen: create an account', () => {
  async function openSignUp(user) {
    await user.click(screen.getByRole('button', { name: 'New here? Create an account' }))
    expect(screen.getByRole('heading', { name: 'Create an account' })).toBeInTheDocument()
  }

  it('refuses a non-UWS email on the spot, without calling the server', async () => {
    const user = renderScreen()
    await openSignUp(user)

    await user.type(screen.getByLabelText('Full name'), 'Sam Outsider')
    await user.type(screen.getByLabelText(/^UWS email/), 'sam@gmail.com')
    await user.type(screen.getByLabelText(/^Password/), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText(/Campus FixIt is for UWS accounts/)).toBeInTheDocument()
    expect(fakeSupabase.auth.signUp).not.toHaveBeenCalled()
  })

  it('needs a name and a password of at least 8 characters', async () => {
    const user = renderScreen()
    await openSignUp(user)

    await user.type(screen.getByLabelText(/^UWS email/), 'sam@studentmail.uws.ac.uk')
    await user.type(screen.getByLabelText(/^Password/), 'short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(fakeSupabase.auth.signUp).not.toHaveBeenCalled()
  })

  it('creates the account with the name for the profile, then says to check the inbox', async () => {
    const user = renderScreen()
    await openSignUp(user)

    await user.type(screen.getByLabelText('Full name'), ' Sam Student ')
    await user.type(screen.getByLabelText(/^UWS email/), 'sam@studentmail.uws.ac.uk')
    await user.type(screen.getByLabelText(/^Password/), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(fakeSupabase.auth.signUp).toHaveBeenCalledWith({
      email: 'sam@studentmail.uws.ac.uk',
      password: 'long-enough',
      options: { data: { full_name: 'Sam Student' }, emailRedirectTo: window.location.origin },
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Check your inbox at sam@studentmail.uws.ac.uk/,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/If you already have an account/)

    await user.click(screen.getByRole('button', { name: 'Back to sign in' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows the server refusal (sign-up hook) as the UWS message', async () => {
    fakeSupabase.auth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Campus FixIt is for UWS accounts. Use your UWS email.' },
    })
    const user = renderScreen()
    await openSignUp(user)

    await user.type(screen.getByLabelText('Full name'), 'Sam')
    await user.type(screen.getByLabelText(/^UWS email/), 'sam@uws.ac.uk')
    await user.type(screen.getByLabelText(/^Password/), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Campus FixIt is for UWS accounts/)
  })
})

describe('AuthScreen: forgot password', () => {
  it('sends the reset link back to this app and does not reveal whether the account exists', async () => {
    const user = renderScreen()
    await user.click(screen.getByRole('button', { name: 'Forgot your password?' }))

    await user.type(screen.getByLabelText('UWS email'), 'sam@uws.ac.uk')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))

    expect(fakeSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('sam@uws.ac.uk', {
      redirectTo: window.location.origin,
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      /If there is an account for sam@uws.ac.uk/,
    )
  })
})

describe('AuthScreen offline', () => {
  it('disables every submit button', async () => {
    const user = userEvent.setup()
    render(<AuthScreen online={false} />)

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'New here? Create an account' }))
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled()
  })
})
