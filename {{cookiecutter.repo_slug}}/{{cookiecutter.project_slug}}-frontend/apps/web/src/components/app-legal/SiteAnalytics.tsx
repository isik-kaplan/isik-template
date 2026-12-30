'use client'

import { usePathname } from 'next/navigation'

import { useEffect, useRef } from 'react'

import type { Analytics } from '@/lib/analytics'
import { useAnalyticsChoice } from '@/lib/analyticsChoice'
import { countView } from '@/lib/countView'
import { forgetGoogle } from '@/lib/googleAnalytics'

/** Counts each page once: with a tool that stores anything (Google's), only once the visitor said yes, which CookieCard
 *  asks. `analytics` is the server's word, null where nothing may be counted. */
export function SiteAnalytics({ analytics }: { analytics: Analytics | null }) {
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

  return null
}
