import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatBytes, readStorageStatus, requestPersistentStorage } from './storage.js'

// jsdom has no navigator.storage, so each test installs the one it needs.
function mockStorage(storage) {
  Object.defineProperty(navigator, 'storage', { configurable: true, value: storage })
}

afterEach(() => {
  delete navigator.storage
})

describe('requestPersistentStorage', () => {
  it('resolves to null when the browser has no Storage API', async () => {
    expect(await requestPersistentStorage()).toBeNull()
  })

  it('asks the browser and passes on a yes', async () => {
    const persist = vi.fn(async () => true)
    mockStorage({ persisted: async () => false, persist })

    expect(await requestPersistentStorage()).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('passes on a no', async () => {
    mockStorage({ persisted: async () => false, persist: async () => false })

    expect(await requestPersistentStorage()).toBe(false)
  })

  it('does not ask again when the storage is already protected', async () => {
    const persist = vi.fn()
    mockStorage({ persisted: async () => true, persist })

    expect(await requestPersistentStorage()).toBe(true)
    expect(persist).not.toHaveBeenCalled()
  })

  it('resolves to false instead of failing when the browser throws', async () => {
    mockStorage({
      persisted: async () => false,
      persist: async () => {
        throw new Error('not allowed here')
      },
    })

    expect(await requestPersistentStorage()).toBe(false)
  })
})

describe('readStorageStatus', () => {
  it('resolves to null when the browser has no Storage API', async () => {
    expect(await readStorageStatus()).toBeNull()
  })

  it('reads the protection and the estimate', async () => {
    mockStorage({
      persisted: async () => true,
      persist: async () => true,
      estimate: async () => ({ usage: 1000, quota: 5000 }),
    })

    expect(await readStorageStatus()).toEqual({ persisted: true, usage: 1000, quota: 5000 })
  })

  it('gives null numbers when the browser has no estimate', async () => {
    mockStorage({ persisted: async () => false, persist: async () => false })

    expect(await readStorageStatus()).toEqual({ persisted: false, usage: null, quota: null })
  })
})

describe('formatBytes', () => {
  it('picks a readable unit', () => {
    expect(formatBytes(0)).toBe('0 bytes')
    expect(formatBytes(512)).toBe('512 bytes')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(3355443)).toBe('3.2 MB')
    expect(formatBytes(1.5 * 1024 ** 3)).toBe('1.5 GB')
  })
})
