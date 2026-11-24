// Adds DOM matchers such as toBeInTheDocument() to Vitest's expect.
import '@testing-library/jest-dom/vitest'
// Node has no IndexedDB: this installs an in-memory one for Dexie to use.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, vi } from 'vitest'
import { whenSyncIdle } from '../sync/syncEngine.js'
import { resetFakeSupabase } from './mockSupabase.js'

// A sync started by one test must not write into the next test's database.
afterEach(async () => {
  await whenSyncIdle()
})

// No test talks to the real Supabase: every test gets the fake client from
// mockSupabase.js, with a signed-in student by default.
vi.mock('../lib/supabase.js', async () => {
  const { fakeSupabase } = await import('./mockSupabase.js')
  return { supabase: fakeSupabase, isSupabaseConfigured: true }
})

// The sync engine talks to the server only through src/sync/api.js: every
// test gets the in-memory server from fakeSyncServer.js instead.
vi.mock('../sync/api.js', async () => {
  const { fakeApi } = await import('./fakeSyncServer.js')
  return fakeApi
})

// The service worker exists only in a production build. Tests get a quiet
// version of the plugin's React hook; UpdatePrompt.test.jsx sets its own.
vi.mock('virtual:pwa-register/react', async () => {
  const { useState } = await import('react')
  return {
    useRegisterSW: () => ({
      offlineReady: useState(false),
      needRefresh: useState(false),
      updateServiceWorker: () => Promise.resolve(),
    }),
  }
})

beforeEach(async () => {
  // AuthProvider keeps the last profile there; each test starts without one.
  globalThis.localStorage?.clear()
  resetFakeSupabase()
  const { fakeServer } = await import('./fakeSyncServer.js')
  fakeServer.reset()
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
