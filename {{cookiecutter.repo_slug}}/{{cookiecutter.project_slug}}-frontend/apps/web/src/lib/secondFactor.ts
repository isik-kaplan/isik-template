import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

export type SecondFactor = ApiType<'SecondFactor'>

// Set on the 403 the backend gives a person it requires a second factor of, while they have none.
export const SECOND_FACTOR_REQUIRED_HEADER = 'X-Second-Factor-Required'

export const SECOND_FACTOR_SETUP_PATH = '/profile/two-factor'

/** The day a second factor becomes required of somebody still without one, while it is ahead: the reminder's. */
export function secondFactorDue(factor: SecondFactor | undefined): string | null {
  return factor?.required && !factor.has ? factor.required_from : null
}

/** Whether the backend already turns this person away until they set one up. */
export function secondFactorGated(factor: SecondFactor): boolean {
  return factor.required && !factor.has && factor.required_from === null
}

/** The pages a person the backend holds may still open: setting one up, signing in or out, and the public docs. */
export function mayStayUngated(pathname: string): boolean {
  return [SECOND_FACTOR_SETUP_PATH, '/auth/', '/docs/', '/whats-new'].some((start) => pathname.startsWith(start))
}

/** A "YYYY-MM-DD" day, spelled out or shortened in `language`. Read in UTC, so no time zone moves it to the day before. */
export function formatDay(day: string, language: string, dateStyle: 'long' | 'medium' = 'long'): string {
  return new Date(day).toLocaleDateString(language, { dateStyle, timeZone: 'UTC' })
}
