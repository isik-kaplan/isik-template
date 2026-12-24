import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api'

// Set on the 403 the backend gives a person whose account waits for their birth date.
export const AGE_REQUIRED_HEADER = 'X-Age-Required'

export const AGE_PATH = '/auth/age'
export const TOO_YOUNG_PATH = '/auth/too-young'

/** What the session says of somebody whose account waits already; ahead of that, it names the day. */
export const DUE_NOW = 'now'

const NOTE_KEY = 'too-young'
// A second try with another date is stopped meanwhile. No longer: others use this browser too.
export const NOTE_LASTS_MS = 24 * 60 * 60 * 1000

function storage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    // Refused by the browser: there is none.
  }
}

/** Notes in this browser alone that somebody was turned away: when, and nothing about them. It stops nobody who
 *  clears it or takes another device, and isn't meant to. */
export function noteTurnedAway(): void {
  storage()?.setItem(NOTE_KEY, String(Date.now()))
}

export function wasTurnedAway(): boolean {
  const noted = storage()?.getItem(NOTE_KEY)
  if (Date.now() - Number(noted) < NOTE_LASTS_MS) return true
  storage()?.removeItem(NOTE_KEY)
  return false
}

/** What a refused signup says of the birth date: that they are too young, that one is needed, or nothing. */
export function birthDateRefusal(error: unknown): 'too_young' | 'asked' | null {
  const refused = errorsOf(error)?.find(({ param }) => param === 'birth_date')
  if (!refused) return null
  return refused.code === 'too_young' ? 'too_young' : 'asked'
}

export type DatePart = 'day' | 'month' | 'year'

/** The order dates are written in, in `language`. */
export function datePartOrder(language: string): DatePart[] {
  const parts = new Intl.DateTimeFormat(language).formatToParts(new Date(0)).map(({ type }) => type)
  return parts.filter((type): type is DatePart => type === 'day' || type === 'month' || type === 'year')
}

/** "YYYY-MM-DD" as typed, which the server judges; empty until all three are there. */
export function birthDateOf({ day, month, year }: Partial<Record<DatePart, string>>): string {
  if (!day || !month || !year) return ''
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

/** The time zone this device is set to, for what day it is there. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** The date spelled out in `language`; as typed when it is no date, for them to see what is wrong with it. */
export function spelledOut(birthDate: string, language: string): string {
  const date = new Date(birthDate)
  // JavaScript rolls some impossible days, such as 30 February, over into the next month.
  const real = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(birthDate)
  return real ? date.toLocaleDateString(language, { dateStyle: 'long', timeZone: 'UTC' }) : birthDate
}

/** The pages an account that waits for a birth date may still open: the question, signing in or out, public docs. */
export function mayStayUnasked(pathname: string): boolean {
  return ['/auth/', '/docs/', '/whats-new'].some((start) => pathname.startsWith(start))
}
