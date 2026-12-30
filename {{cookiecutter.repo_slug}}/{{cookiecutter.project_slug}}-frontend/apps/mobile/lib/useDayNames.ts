import { deviceTimeZone } from '@/lib/age'
import { useTranslation } from '@/lib/i18n'

import { dayIn, written } from '@{{ cookiecutter.repo_slug }}/api'

/** The day a moment falls on here, and what to call one. */
export function useDayNames() {
  const { t, i18n } = useTranslation()
  const zone = deviceTimeZone()
  const now = new Date()
  const today = dayIn(zone, now)
  // Noon of today, a day earlier: no change of the clocks moves it off yesterday.
  const yesterday = dayIn('UTC', new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000))
  return {
    dayOf: (at: string) => dayIn(zone, new Date(at)),
    named(day: string): string {
      if (day === today) return t('dayToday')
      if (day === yesterday) return t('dayYesterday')
      const thisYear = day.slice(0, 4) === today.slice(0, 4)
      return written(day, i18n.language, { month: 'long', day: 'numeric', ...(!thisYear && { year: 'numeric' }) })
    },
  }
}
