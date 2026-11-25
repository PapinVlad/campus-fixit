import { describe, expect, it } from 'vitest'
import { describeSyncError } from './syncErrorText.js'

describe('describeSyncError', () => {
  it('explains the common errors in plain words', () => {
    expect(describeSyncError('Failed to fetch')).toBe("Couldn't reach the server.")
    expect(describeSyncError('JWT expired')).toBe('Your sign-in has expired. Sign out and sign in again.')
    expect(describeSyncError('new row violates row-level security policy')).toBe(
      'The server did not accept a change.',
    )
    expect(describeSyncError('503 Service Unavailable')).toBe('The server is busy or not answering.')
  })

  it('does not read numbers inside ids or Storage errors as status codes', () => {
    expect(describeSyncError('invalid input syntax for type uuid: "3f2a4019-77aa-4503-9e1c"')).toBe(
      'Something went wrong while syncing.',
    )
    expect(describeSyncError('Object not found in storage bucket')).toBe('Something went wrong while syncing.')
    expect(describeSyncError('QuotaExceededError')).toBe('This device is out of storage.')
  })

  it('falls back to a general sentence, and to null without an error', () => {
    expect(describeSyncError('Something odd')).toBe('Something went wrong while syncing.')
    expect(describeSyncError(null)).toBeNull()
  })
})
