// Turns a hook status + the stored browser permission into the message the
// user needs. Pure functions: no React, easy to test.
//
// The key rule: once the user picks "Never allow", the permission is 'denied'
// and the browser does not show its prompt again. A web page cannot bring the
// prompt back and cannot open the browser settings, so "Try again" would do
// nothing (canRetry: false). Instead the problem carries a `guide`: the steps
// the user follows in the site settings (shown by PermissionGuide). The hooks
// listen for the change and continue by themselves.

function siteSettingGuide(permissionLabel) {
  return {
    permissionLabel,
    buttonLabel: `Allow ${permissionLabel.toLowerCase()}`,
    steps: [
      'Tap the icon to the left of the address bar (a lock or two sliders).',
      `Tap Permissions, then ${permissionLabel}.`,
      'Choose Allow and come back to this screen.',
    ],
    hint: `Installed app: Android Settings → Apps → Campus FixIt → Permissions → ${permissionLabel}.`,
  }
}

// status: from useGeolocation. permission: from usePermissionState.
// Returns null when there is nothing wrong.
export function describeLocationProblem(status, permission) {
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
      guide: siteSettingGuide('Location'),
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
export function describeCameraProblem(status, permission) {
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
      text: 'The browser will not ask again. Allow the camera in the site settings, or upload a photo instead.',
      canRetry: false,
      guide: siteSettingGuide('Camera'),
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
