import { cookies } from 'next/headers'

import { TIME_ZONE_COOKIE_NAME } from '@/lib/timeZoneCookie'

/** The time zone this browser said it was in, or UTC until it has, so the first draw already has its hours. */
export async function lastTimeZone(): Promise<string> {
  const said = (await cookies()).get(TIME_ZONE_COOKIE_NAME)?.value
  try {
    // String(undefined) is no time zone at all, like any other text that is not one.
    return new Intl.DateTimeFormat('en', { timeZone: String(said) }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}
