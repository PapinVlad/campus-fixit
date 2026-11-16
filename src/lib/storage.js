// Storage Manager API (navigator.storage). Browsers may delete a site's
// IndexedDB when the device runs short of space, unless the storage is
// marked "persistent". Not every browser has the API, so it is checked first.

export function isStorageApiSupported() {
  return Boolean(navigator.storage?.persist && navigator.storage?.persisted)
}

// Asks the browser to keep this app's data. Chrome decides by itself, with
// no prompt (installed app, notifications, how often the site is used);
// Firefox asks the user. Resolves to true (protected), false (refused) or
// null (no API). Asking again when it is already granted changes nothing.
export async function requestPersistentStorage() {
  if (!isStorageApiSupported()) return null

  try {
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

// { persisted, usage, quota } in bytes; usage and quota are null where the
// browser gives no estimate. null when there is no API at all.
export async function readStorageStatus() {
  if (!isStorageApiSupported()) return null

  try {
    const persisted = await navigator.storage.persisted()
    const estimate = (await navigator.storage.estimate?.()) ?? {}
    return { persisted, usage: estimate.usage ?? null, quota: estimate.quota ?? null }
  } catch {
    return null
  }
}

// 1536 → "1.5 KB", 3355443 → "3.2 MB".
export function formatBytes(bytes) {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return unit === 0 ? `${value} bytes` : `${value.toFixed(1)} ${units[unit]}`
}
