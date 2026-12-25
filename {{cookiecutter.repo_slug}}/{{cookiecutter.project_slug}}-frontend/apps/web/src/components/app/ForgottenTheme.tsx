'use client'

import { useEffect } from 'react'

/** Keeps a theme forgotten in one tab forgotten: next-themes answers the deletion in every other tab by storing the
 *  default again. Inside its provider, so this listener is added first and can stop the event. */
export function ForgottenTheme() {
  useEffect(() => {
    const hold = (event: StorageEvent) => {
      if (event.key === 'theme' && !event.newValue) event.stopImmediatePropagation()
    }
    window.addEventListener('storage', hold)
    return () => window.removeEventListener('storage', hold)
  }, [])
  return null
}
