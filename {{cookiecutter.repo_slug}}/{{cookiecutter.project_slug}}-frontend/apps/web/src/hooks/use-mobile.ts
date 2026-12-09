import * as React from 'react'

const MOBILE_BREAKPOINT = 768
const NARROW = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscribe(announce: () => void) {
  const mql = window.matchMedia(NARROW)
  mql.addEventListener('change', announce)
  return () => mql.removeEventListener('change', announce)
}

export function useIsMobile() {
  // Hydration starts from the server's answer rather than the window's: a first client render that
  // contradicts the markup is React error #418. The store corrects it before paint.
  return React.useSyncExternalStore(
    subscribe,
    () => window.innerWidth < MOBILE_BREAKPOINT,
    () => false
  )
}
