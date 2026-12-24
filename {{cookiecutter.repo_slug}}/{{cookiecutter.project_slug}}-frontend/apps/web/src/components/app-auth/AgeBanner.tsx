'use client'

import { usePathname } from 'next/navigation'

import { useEffect } from 'react'

import { useClientTranslation } from '@/i18n/client'
import { useLanguage } from '@/lib/LanguageContext'
import { AGE_PATH, DUE_NOW, mayStayUnasked } from '@/lib/age'
import { formatDay } from '@/lib/secondFactor'

/** On every page of somebody who has to give their birth date: from when, and where. Once the account waits for it,
 *  any other page sends them there. The session says so already, so nothing is asked for it. */
export function AgeBanner({ due }: { due: string }) {
  const { t } = useClientTranslation(['auth'])
  const language = useLanguage()
  const pathname = usePathname()
  const now = due === DUE_NOW

  useEffect(() => {
    if (now && !mayStayUnasked(pathname)) window.location.assign(AGE_PATH)
  }, [now, pathname])

  if (now || pathname === AGE_PATH) return null
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-primary/40 bg-background px-4 py-2 text-sm"
    >
      <span>{t('auth:ageBanner', { date: formatDay(due, language) })}</span>
      <a href={AGE_PATH} className="font-medium text-primary-ink underline underline-offset-4">
        {t('auth:ageBannerLink')}
      </a>
    </div>
  )
}
