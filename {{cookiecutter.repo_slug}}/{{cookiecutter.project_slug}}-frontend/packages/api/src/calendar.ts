/** Days as `2026-12-29` and months as `2026-12`, whose order is that of their text, and which no time zone moves. */

const at = (day: string) => new Date(`${day}T00:00:00Z`)

/** The day `moment` falls on in `timeZone`. */
export function dayIn(timeZone: string, moment: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const said = Object.fromEntries(parts.formatToParts(moment).map(({ type, value }) => [type, value]))
  return `${said.year}-${said.month}-${said.day}`
}

export const monthOf = (day: string): string => day.slice(0, 7)

export function monthAfter(month: string, by: number): string {
  const date = at(`${month}-01`)
  date.setUTCMonth(date.getUTCMonth() + by)
  return monthOf(date.toISOString())
}

/** The days of `month`, and how many of its first week belong to the month before; weeks start on Monday. */
export function daysOf(month: string): { days: string[]; before: number } {
  const first = at(`${month}-01`)
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const days = Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
  return { days, before: (first.getUTCDay() + 6) % 7 }
}

/** How `locale` writes a day or, given the first of one, a month. */
export const written = (day: string, locale: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(at(day))

/** The seven weekdays, from Monday, as `locale` shortens them. */
export const weekdays = (locale: string): string[] =>
  // The first of January 2024 was one.
  Array.from({ length: 7 }, (_, index) => written(`2024-01-0${index + 1}`, locale, { weekday: 'short' }))
