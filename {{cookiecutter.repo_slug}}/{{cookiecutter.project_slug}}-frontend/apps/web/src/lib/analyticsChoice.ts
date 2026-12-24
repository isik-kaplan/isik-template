import { useSyncExternalStore } from 'react'

const KEY = 'analytics-choice'
const CHANGED = 'analytics-choice'
// Raise it when the banner's wording, or what is sent, changes: everybody is asked again.
export const CHOICE_VERSION = 1
export const CHOICE_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000

type Choice = 'accepted' | 'rejected'
/** `refused` is the browser's own signal, which nothing said here overrides; `unknown` is before the browser has it. */
export type AnalyticsChoice = Choice | 'refused' | 'unasked' | 'unknown'

// For a browser that stores nothing: the choice holds until the page is left.
let unsaved: string | null = null

function saved(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? unsaved
  } catch {
    return unsaved
  }
}

function browserRefuses(): boolean {
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & { globalPrivacyControl?: boolean }
  return globalPrivacyControl === true || doNotTrack === '1'
}

export function analyticsChoice(): AnalyticsChoice {
  if (browserRefuses()) return 'refused'
  try {
    const { choice, version, at } = JSON.parse(saved() ?? '{}') as { choice?: unknown; version?: unknown; at: string }
    const standing = version === CHOICE_VERSION && Date.now() - Date.parse(at) < CHOICE_LIFETIME_MS
    if (standing && (choice === 'accepted' || choice === 'rejected')) return choice
  } catch {
    // Not what this wrote: asked again.
  }
  return 'unasked'
}

export function chooseAnalytics(choice: Choice): void {
  const kept = JSON.stringify({ choice, version: CHOICE_VERSION, at: new Date().toISOString() })
  try {
    window.localStorage.setItem(KEY, kept)
  } catch {
    unsaved = kept
  }
  window.dispatchEvent(new Event(CHANGED))
}

// `storage` is another tab's change, so rejecting in one stops them all.
function subscribe(changed: () => void) {
  window.addEventListener('storage', changed)
  window.addEventListener(CHANGED, changed)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener(CHANGED, changed)
  }
}

export function useAnalyticsChoice(): AnalyticsChoice {
  return useSyncExternalStore(subscribe, analyticsChoice, () => 'unknown')
}
