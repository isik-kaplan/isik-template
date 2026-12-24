import { errorsOf } from '@{{ cookiecutter.repo_slug }}/auth-api/app'

import * as SecureStore from 'expo-secure-store'

export const AGE_ROUTE = '/age'
export const TOO_YOUNG_ROUTE = '/too-young'

/** What the session says of somebody whose account waits already; ahead of that, it names the day. */
export const DUE_NOW = 'now'

const NOTE_KEY = 'too_young'
// A second try with another date is stopped meanwhile. No longer: others use this phone too.
export const NOTE_LASTS_MS = 24 * 60 * 60 * 1000

/** Notes on this phone alone that somebody was turned away: when, and nothing about them. It stops nobody who takes
 *  another device, and isn't meant to. */
export async function noteTurnedAway(): Promise<void> {
  await SecureStore.setItemAsync(NOTE_KEY, String(Date.now())).catch(() => undefined)
}

export async function wasTurnedAway(): Promise<boolean> {
  // A locked keychain says nothing either way: the server judges the date all the same.
  const noted = await SecureStore.getItemAsync(NOTE_KEY).catch(() => undefined)
  if (!noted) return false
  if (Date.now() - Number(noted) < NOTE_LASTS_MS) return true
  await SecureStore.deleteItemAsync(NOTE_KEY)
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
export function birthDateOf({ day, month, year }: Record<DatePart, string>): string {
  if (!day || !month || !year) return ''
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

/** The date spelled out in `language`; as typed when it is no date, for them to see what is wrong with it. */
export function spelledOut(birthDate: string, language: string): string {
  const date = new Date(birthDate)
  // JavaScript rolls some impossible days, such as 30 February, over into the next month.
  const real = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(birthDate)
  return real ? date.toLocaleDateString(language, { dateStyle: 'long', timeZone: 'UTC' }) : birthDate
}

/** The time zone this phone is set to, for what day it is there. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
