'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { useEffect, useRef } from 'react'

import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import type { Analytics } from '@/lib/analytics'
import { chooseAnalytics, useAnalyticsChoice } from '@/lib/analyticsChoice'
import { countView } from '@/lib/countView'
import { forgetGoogle } from '@/lib/googleAnalytics'
import { inTheShell } from '@/lib/shellSurface'
import { STORAGE_PAGE } from '@/lib/storageDisclosure'

/** Counts each page once, and asks first where the tool stores anything (Google's). `analytics` is the server's word,
 *  null where nothing may be counted. The question is part of the page, above it: it covers nothing, is reached first
 *  by keyboard, and can be left unanswered, which counts nobody. */
export function SiteAnalytics({ analytics }: { analytics: Analytics | null }) {
  const { t } = useClientTranslation(['legal'])
  const pathname = usePathname()
  const choice = useAnalyticsChoice()
  const counted = useRef<string | null>(null)
  const asks = analytics?.tool === 'google'
  const counts = analytics !== null && (!asks || choice === 'accepted')

  useEffect(() => {
    if (counts && counted.current !== pathname) {
      counted.current = pathname
      countView(analytics, pathname)
    }
    // Rejected, lapsed, or another tool since: what Google left goes. Not before the choice is read.
    if (choice !== 'unknown' && !(asks && counts)) forgetGoogle()
    if (!counts) counted.current = null
  }, [analytics, asks, choice, counts, pathname])

  if (!asks) return null
  // The storage page has the same question in its own words, and the shell fills the window.
  const shown = choice === 'unasked' && pathname !== STORAGE_PAGE && !inTheShell(pathname)
  return (
    <div aria-live="polite">
      {shown && (
        <section
          aria-label={t('legal:analyticsBannerLabel')}
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-border px-6 py-3 text-sm"
        >
          <p>
            {t('legal:analyticsBanner')}{' '}
            <Link href={STORAGE_PAGE} className="underline underline-offset-4">
              {t('legal:footerStorageLink')}
            </Link>
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => chooseAnalytics('rejected')}>
              {t('legal:analyticsReject')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => chooseAnalytics('accepted')}>
              {t('legal:analyticsAccept')}
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
