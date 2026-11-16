// Adds DOM matchers such as toBeInTheDocument() to Vitest's expect.
import '@testing-library/jest-dom/vitest'
// Node has no IndexedDB: this installs an in-memory one for Dexie to use.
import 'fake-indexeddb/auto'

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
