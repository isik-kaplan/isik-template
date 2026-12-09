'use client'

import { usePathname } from 'next/navigation'

import { useEffect, useState } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { createApi } from '@/lib/apiClients'
import { apiOrigin } from '@/lib/apiOrigin'
import {
  SECOND_FACTOR_SETUP_PATH,
  formatDay,
  mayStayUngated,
  secondFactorDue,
  secondFactorGated,
} from '@/lib/secondFactor'

/** On every page while a second factor will soon be required of somebody without one: from when, and where to set it
 *  up. Once it is required, any other page sends them to set one up - a page that only reads `me` would open
 *  otherwise. Asked for in the browser, so no page waits on it. */
export function SecondFactorBanner() {
  const { t } = useClientTranslation(['auth'])
  const language = useLanguage()
  const pathname = usePathname()
  const [due, setDue] = useState<string | null>(null)

  useEffect(() => {
    createApi(apiOrigin())
      .me()
      .then(({ data }) => {
        const factor = data?.second_factor
        if (factor && secondFactorGated(factor) && !mayStayUngated(pathname)) {
          window.location.assign(SECOND_FACTOR_SETUP_PATH)
          return
        }
        setDue(secondFactorDue(factor))
      })
      // A failed ask leaves the page as it is.
      .catch(() => undefined)
  }, [pathname])

  if (!due) return null
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-primary/40 bg-background px-4 py-2 text-sm"
    >
      <span>{t('auth:secondFactorBanner', { date: formatDay(due, language) })}</span>
      {/* A plain link: on the admin's host the page is the app's, a whole load away. */}
      <a href={SECOND_FACTOR_SETUP_PATH} className="font-medium text-primary-ink underline underline-offset-4">
        {t('auth:secondFactorBannerLink')}
      </a>
    </div>
  )
}
