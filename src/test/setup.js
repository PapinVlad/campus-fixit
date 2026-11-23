// Adds DOM matchers such as toBeInTheDocument() to Vitest's expect.
import '@testing-library/jest-dom/vitest'
// Node has no IndexedDB: this installs an in-memory one for Dexie to use.
import 'fake-indexeddb/auto'
import { beforeEach, vi } from 'vitest'
import { resetFakeSupabase } from './mockSupabase.js'

// No test talks to the real Supabase: every test gets the fake client from
// mockSupabase.js, with a signed-in student by default.
vi.mock('../lib/supabase.js', async () => {
  const { fakeSupabase } = await import('./mockSupabase.js')
  return { supabase: fakeSupabase, isSupabaseConfigured: true }
})

beforeEach(() => {
  resetFakeSupabase()
})

// jsdom does not implement the <dialog> methods, so tests get a minimal version.
// (Skipped for test files that run in the plain Node environment.)
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
