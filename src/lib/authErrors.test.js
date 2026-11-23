import { describe, expect, it } from 'vitest'
import { isUwsEmail, isValidEmail, NOT_UWS_MESSAGE, toFriendlyAuthError } from './authErrors.js'

describe('isUwsEmail', () => {
  it('accepts the two UWS domains, in any case and with spaces around', () => {
    expect(isUwsEmail('b00123456@studentmail.uws.ac.uk')).toBe(true)
    expect(isUwsEmail('  Jane.Doe@UWS.ac.uk ')).toBe(true)
  })

  it('refuses other domains, look-alikes included', () => {
    expect(isUwsEmail('someone@gmail.com')).toBe(false)
    expect(isUwsEmail('someone@uws.ac.uk.evil.com')).toBe(false)
    expect(isUwsEmail('someone@notuws.ac.uk')).toBe(false)
    expect(isUwsEmail('no-at-sign')).toBe(false)
  })
})

describe('isValidEmail', () => {
  it('needs something@domain.tld', () => {
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail('a@b')).toBe(false)
    expect(isValidEmail('')).toBe(false)
  })
})

describe('toFriendlyAuthError', () => {
  it('is empty without an error', () => {
    expect(toFriendlyAuthError(null)).toBe('')
  })

  it.each([
    [{ code: 'invalid_credentials', message: 'Invalid login credentials' }, /email or password/],
    [{ message: 'Invalid login credentials' }, /email or password/],
    [{ code: 'email_not_confirmed' }, /Confirm your email/],
    [{ code: 'user_already_exists' }, /already exists/],
    [{ code: 'weak_password' }, /longer password/],
    [{ code: 'over_email_send_rate_limit' }, /Too many attempts/],
    [{ code: 'same_password' }, /different from the old/],
    [{ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, /Could not reach/],
    [{ message: 'Something unexpected' }, /Something went wrong/],
  ])('%o → a sentence for the user', (error, expected) => {
    expect(toFriendlyAuthError(error)).toMatch(expected)
  })

  it('passes on the sign-up hook refusal as the UWS message', () => {
    const error = {
      code: 'unexpected_failure',
      message: 'Campus FixIt is for UWS accounts. Use your @studentmail.uws.ac.uk or @uws.ac.uk email.',
    }
    expect(toFriendlyAuthError(error)).toBe(NOT_UWS_MESSAGE)
  })
})
