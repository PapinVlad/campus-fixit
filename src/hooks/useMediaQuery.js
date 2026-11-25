import { useCallback, useSyncExternalStore } from 'react'

// matchMedia is missing in very old browsers and in the test environment;
// there every query counts as "not matching" (the phone layout).
function getMediaQueryList(query) {
  return typeof window.matchMedia === 'function' ? window.matchMedia(query) : null
}

// true while the CSS media query matches, e.g. useMediaQuery('(min-width: 768px)').
// useSyncExternalStore re-renders the component when the answer changes
// (window resized, tablet rotated, system theme switched).
export function useMediaQuery(query) {
  const subscribe = useCallback(
    (onChange) => {
      const list = getMediaQueryList(query)
      list?.addEventListener?.('change', onChange)
      return () => list?.removeEventListener?.('change', onChange)
    },
    [query],
  )

  return useSyncExternalStore(subscribe, () => getMediaQueryList(query)?.matches ?? false)
}

// The width at which two panes fit side by side (tablet portrait and up).
export const WIDE_LAYOUT = '(min-width: 768px)'
