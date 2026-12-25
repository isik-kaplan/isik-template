import { useSyncExternalStore } from 'react'

const KEY = 'storage-off'
const CHANGED = 'storage-off'

/** The names a visitor said not to keep, on /docs/storage. */
function refused(): unknown[] {
  try {
    const said: unknown = JSON.parse(String(window.localStorage.getItem(KEY)))
    return Array.isArray(said) ? said : []
  } catch {
    return []
  }
}

/** Whether the site may store `name`, a cookie or a local storage key storage.json lets a visitor turn off. Ask before
 *  each write. */
export function mayKeep(name: string): boolean {
  return !refused().includes(name)
}

/** Lets the site store `name` again, or forgets it now and from here on. */
export function chooseToKeep(name: string, on: boolean): void {
  const others = refused().filter((each) => each !== name)
  const off = on ? others : [...others, name]
  try {
    if (off.length > 0) window.localStorage.setItem(KEY, JSON.stringify(off))
    else window.localStorage.removeItem(KEY)
    if (!on) window.localStorage.removeItem(name)
  } catch {
    // A browser that stores nothing has nothing to forget.
  }
  if (!on) document.cookie = `${name}=; path=/; max-age=0`
  window.dispatchEvent(new Event(CHANGED))
}

// `storage` is another tab's change.
function subscribe(changed: () => void) {
  window.addEventListener('storage', changed)
  window.addEventListener(CHANGED, changed)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener(CHANGED, changed)
  }
}

export function useMayKeep(name: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => mayKeep(name),
    () => true
  )
}
