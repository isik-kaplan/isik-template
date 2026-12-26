import { CONFIG } from '@/config/public'

/** The local storage key, and the name a visitor turns the whole copy off by on /docs/storage. */
export const OFFLINE_COPY = 'offline-copy'

/** Whose copy this browser holds, in what language, for how many days, when it was last brought up to date (which the engine forgets
 *  once closed), and the day its offline page was last stored. */
export type Kept = { user: string; language: string; days: number; synced?: number; page?: string }

export function readKept(): Kept | null {
  try {
    const kept: unknown = JSON.parse(String(window.localStorage.getItem(OFFLINE_COPY)))
    const { user, days } = kept as Kept
    return typeof user === 'string' && typeof days === 'number' ? (kept as Kept) : null
  } catch {
    return null
  }
}

export function writeKept(kept: Kept): void {
  window.localStorage.setItem(OFFLINE_COPY, JSON.stringify(kept))
}

// The app and the admin each keep a copy, and neither reaches the other's: this cookie, which both see, says who signed out.
const SIGNED_OUT = 'offline-signed-out'

/** Tells the other host's copy its person signed out here. */
export function saySignedOut(user: string): void {
  document.cookie = `${SIGNED_OUT}=${user}; domain=${CONFIG.DOMAIN}; path=/; max-age=${90 * 24 * 60 * 60}; samesite=lax`
}

export function hasSignedOut(user: string): boolean {
  return document.cookie.split('; ').includes(`${SIGNED_OUT}=${user}`)
}

export function forgetSignedOut(): void {
  document.cookie = `${SIGNED_OUT}=; domain=${CONFIG.DOMAIN}; path=/; max-age=0`
}
