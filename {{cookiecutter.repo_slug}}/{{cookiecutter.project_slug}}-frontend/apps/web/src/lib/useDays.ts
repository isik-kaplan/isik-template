'use client'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { useTimeZone } from '@/lib/TimeZoneContext'

/** Moments in the reader's own language and time zone. */
export function useWhen() {
  const locale = useLanguage()
  const timeZone = useTimeZone()
  const written = (options: Intl.DateTimeFormatOptions) => {
    let format: Intl.DateTimeFormat | undefined
    return (at: string | Date) => {
      format ??= new Intl.DateTimeFormat(locale, { ...options, timeZone })
      return format.format(new Date(at))
    }
  }
  return {
    day: written({ dateStyle: 'long' }),
    /** The same, shorter. */
    date: written({ dateStyle: 'medium' }),
    time: written({ timeStyle: 'short' }),
    moment: written({ dateStyle: 'medium', timeStyle: 'short' }),
    /** To the second. */
    exact: written({ dateStyle: 'medium', timeStyle: 'medium' }),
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
