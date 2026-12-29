'use client'

import { useSyncExternalStore } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'

const never = () => () => {}

/** This browser's time zone, once it is known: the server renders in UTC, and hydrating has to match it. */
function useTimeZone(): string {
  return useSyncExternalStore(
    never,
    () => new Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => 'UTC'
  )
}

/** Moments in the reader's own language and time zone. */
export function useWhen() {
  const locale = useLanguage()
  const timeZone = useTimeZone()
  const written = (options: Intl.DateTimeFormatOptions) => {
    const format = new Intl.DateTimeFormat(locale, { ...options, timeZone })
    return (at: string | Date) => format.format(new Date(at))
  }
  return {
    day: written({ dateStyle: 'long' }),
    time: written({ timeStyle: 'short' }),
    moment: written({ dateStyle: 'medium', timeStyle: 'short' }),
  }
}

/** Rows already in order, split by the day each happened on, the latest two by name. */
export function useDays<Row>(rows: Row[], at: (row: Row) => string) {
  const { t } = useClientTranslation(['auth'])
  const { day, time } = useWhen()
  const now = new Date()
  const yesterday = new Date(now.getTime() - 86_400_000)
  const days: { day: string; heading: string; rows: Row[] }[] = []
  for (const row of rows) {
    const on = day(at(row))
    if (days.at(-1)?.day !== on) {
      let heading = on
      if (on === day(now)) heading = t('auth:dayToday')
      else if (on === day(yesterday)) heading = t('auth:dayYesterday')
      days.push({ day: on, heading, rows: [] })
    }
    days.at(-1)!.rows.push(row)
  }
  return { days, time }
}
