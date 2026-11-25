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

  it('falls back to a general sentence, and to null without an error', () => {
    expect(describeSyncError('Something odd')).toBe('Something went wrong while syncing.')
    expect(describeSyncError(null)).toBeNull()
  })
})
