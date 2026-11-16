// Turns a hook status + the stored browser permission into the message the
// user needs. Pure functions: no React, easy to test.
//
// The key rule: once the user picks "Never allow", the permission is 'denied'
// and the browser does not show its prompt again. A web page cannot bring the
// prompt back and cannot open the browser settings, so "Try again" would do
// nothing (canRetry: false). Instead the problem carries a `guide`: the steps
// the user follows in the site settings (shown by PermissionGuide). The hooks
// listen for the change and continue by themselves.
//
// The steps depend on where the app runs (`standalone`, from lib/displayMode.js):
// - browser tab: the site settings open from the icon by the address bar;
// - installed app: there is no address bar, and Android's own "App
//   permissions" screen for the app lists only Notifications. Camera and
//   location are kept in Chrome's site settings, so the user goes there.

function siteSettingGuide(permissionLabel, standalone) {
  const name = permissionLabel.toLowerCase()

  const guide = {
    permissionLabel,
    standalone,
    buttonLabel: `Allow ${name}`,
    // Android can also block Chrome itself, whatever the site setting says.
    stillBlocked: `If it's still blocked: Android Settings → Apps → Chrome → Permissions → allow ${permissionLabel}.`,
  }

  if (standalone) {
    return {
      ...guide,
      intro: `The installed app has no address bar, and its Android permissions screen does not list the ${name}. The setting is kept in Chrome.`,
      steps: [
        'Open Chrome.',
        `Tap ⋮, then Settings → Site settings → ${permissionLabel}.`,
        'Find this site under Blocked, tap it and choose Allow.',
        'Return to this app.',
      ],
    }
  }

  return {
    ...guide,
    intro: 'You chose not to allow it, so the browser will not ask again, and this page cannot open the settings for you.',
    steps: [
      'Tap the icon to the left of the address bar (a lock or two sliders).',
      `Tap Permissions, then ${permissionLabel}.`,
      'Choose Allow and come back to this screen.',
    ],
  }
}

// status: from useGeolocation. permission: from usePermissionState.
// standalone: true inside the installed app. Returns null when there is nothing wrong.
export function describeLocationProblem(status, permission, { standalone = false } = {}) {
  if (status === 'unavailable') {
    return {
      text: 'Location is switched off or has no signal. Swipe down from the top of the screen, turn on Location, then try again.',
      canRetry: true,
    }
  }

  if (status === 'timeout') {
    return { text: 'Finding the location took too long.', canRetry: true }
  }

  if (status !== 'denied') return null

  if (permission === 'denied') {
    return {
      text: 'Location is blocked for this site and the browser will not ask again.',
      canRetry: false,
      guide: siteSettingGuide('Location', standalone),
    }
  }

  if (permission === 'granted') {
    // The site is allowed, so the refusal came from Android itself.
    return {
      text: 'This site is allowed to use location, but Chrome is not. Open Android Settings → Apps → Chrome → Permissions → Location and allow it, then try again.',
      canRetry: true,
    }
  }

  // 'prompt' or 'unknown': asking again shows the browser prompt.
  return { text: 'Location was not allowed.', canRetry: true }
}

// status: from useCamera. permission: from usePermissionState.
// standalone: true inside the installed app.
export function describeCameraProblem(status, permission, { standalone = false } = {}) {
  if (status === 'unavailable') {
    return {
      title: 'No camera found',
      text: 'This device has no camera that the browser can use.',
      canRetry: true,
    }
  }

  if (status === 'error') {
    return {
      title: 'The camera could not start',
      text: 'Another app may be using it. Close that app and try again.',
      canRetry: true,
    }
  }

  if (status !== 'denied') return null

  if (permission === 'denied') {
    return {
      title: 'Camera access is blocked',
      text: "The browser will not ask again. Allow the camera in Chrome's site settings, or upload a photo instead.",
      canRetry: false,
      guide: siteSettingGuide('Camera', standalone),
    }
  }

  if (permission === 'granted') {
    return {
      title: 'Chrome cannot use the camera',
      text: 'This site is allowed to use the camera, but Chrome is not. Open Android Settings → Apps → Chrome → Permissions → Camera and allow it, then try again.',
      canRetry: true,
    }
  }

  return {
    title: 'Camera access was not allowed',
    text: 'Campus FixIt needs the camera to take the evidence photo.',
    canRetry: true,
  }
}
