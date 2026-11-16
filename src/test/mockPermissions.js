import { vi } from 'vitest'

// A stand-in for navigator.permissions that the test controls.
//   const permissions = mockPermissions({ geolocation: 'denied' })
//   permissions.change('geolocation', 'granted')   // fires the "change" event
//   permissions.changeSilently('camera', 'granted') // changes it without the event
// A name that is not listed is rejected, like a browser that does not know it.
export function mockPermissions(states) {
  const statuses = {}

  const query = vi.fn(async ({ name }) => {
    if (!(name in states)) throw new TypeError(`Unknown permission: ${name}`)
    statuses[name] ??= Object.assign(new EventTarget(), { state: states[name] })
    return statuses[name]
  })

  Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query } })

  return {
    query,
    status: (name) => statuses[name],
    change(name, state) {
      statuses[name].state = state
      statuses[name].dispatchEvent(new Event('change'))
    },
    // The setting changed while the app was in the background: no event.
    changeSilently(name, state) {
      statuses[name].state = state
    },
  }
}

export function removeMockPermissions() {
  delete navigator.permissions
}
