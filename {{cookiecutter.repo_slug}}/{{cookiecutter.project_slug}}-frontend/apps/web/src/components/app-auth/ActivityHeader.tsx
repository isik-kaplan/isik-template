'use client'

import Link from 'next/link'

import { DayRangeFilter } from '@/components/app/Filters/DayRangeFilter'
import { type QuickFilter, QuickFilters } from '@/components/app/Filters/QuickFilters'
import { PageTitle } from '@/components/app/PageTitle'
import { buttonVariants } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useTimeZone } from '@/lib/TimeZoneContext'

/** The activity log's heading, with where to go when something in it wasn't them, over the ways to narrow it. */
export function ActivityHeader({ userId, filters }: { userId: string; filters: QuickFilter[] }) {
  const { t } = useClientTranslation(['auth'])
  const timeZone = useTimeZone()

  return (
    <>
      <PageTitle
        description={t('auth:profileActivitySectionHint')}
        actions={
          <Link href="/profile/sessions" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {t('auth:activityNotYou')}
          </Link>
        }
      >
        {t('auth:profileActivityTab')}
      </PageTitle>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <QuickFilters label={t('auth:filterType')} filters={filters} />
        <DayRangeFilter daysWithSome={(api, month) => api.userHistoryDays(userId, month, timeZone)} />
      </div>
    </>
  )
}
