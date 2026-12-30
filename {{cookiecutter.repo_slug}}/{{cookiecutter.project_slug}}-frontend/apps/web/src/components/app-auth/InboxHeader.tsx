'use client'

import { DayRangeFilter } from '@/components/app/Filters/DayRangeFilter'
import { type QuickFilter, QuickFilters } from '@/components/app/Filters/QuickFilters'
import { PageTitle } from '@/components/app/PageTitle'
import { Button } from '@/components/base/button'

import { useClientTranslation } from '@/i18n/client'
import { useTimeZone } from '@/lib/TimeZoneContext'
import { useInbox } from '@/lib/useInbox'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

/** The inbox's heading, with what marks it all read, over the ways to narrow it. */
export function InboxHeader({
  unread: initialUnread,
  counts,
  topics,
}: {
  /** On every day, as marking them all read does. */
  unread: number
  /** Of the days asked for; none where the API didn't say. */
  counts: ApiType<'InboxCounts'> | undefined
  topics: QuickFilter[]
}) {
  const { t } = useClientTranslation(['auth'])
  const timeZone = useTimeZone()
  const { unread, pending, markAllRead } = useInbox({ initialItems: [], initialUnread })
  const { unread: unreadThen } = useInbox({ initialItems: [], initialUnread: counts?.unread ?? 0 })

  return (
    <>
      <PageTitle
        description={t('auth:profileNotificationsSectionHint')}
        actions={
          unread > 0 && (
            <Button variant="outline" size="sm" disabled={pending === 'all'} onClick={markAllRead}>
              {t('auth:profileNotificationsMarkAllRead')}
            </Button>
          )
        }
      >
        {t('auth:profileNotificationsTab')}
      </PageTitle>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <QuickFilters
          label={t('auth:profileNotificationsFilter')}
          filters={[
            { label: t('auth:quickFilterAll'), count: counts?.total, holds: {} },
            {
              label: t('auth:profileNotificationsFilterUnread'),
              count: counts && unreadThen,
              holds: { unread: 'true' },
            },
            ...topics,
          ]}
        />
        <DayRangeFilter daysWithSome={(api, month) => api.notificationDays(month, timeZone)} />
      </div>
    </>
  )
}
