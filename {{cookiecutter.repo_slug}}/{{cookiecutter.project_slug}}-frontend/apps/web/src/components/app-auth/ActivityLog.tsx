import { ActivityHeader } from '@/components/app-auth/ActivityHeader'
import { ActivityTimeline } from '@/components/app-auth/ActivityTimeline'
import { EmptyState } from '@/components/app/EmptyState'
import { type Asked, filtersFor, narrowed, pagedQueryFrom, queryFrom } from '@/components/app/Filters/filterSpec'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'

import { sUseTranslation } from '@/i18n'
import { type ActivityPart, type ActivityQuery, activityParts } from '@/lib/activity'
import { serverApi } from '@/lib/serverApi'

/** What happened to this account and what hangs off it, newest first, narrowed and paged by the address bar. */
export async function ActivityLog({ userId, asked }: { userId: string; asked: Asked }) {
  const { t } = await sUseTranslation(['auth'])
  const by = filtersFor<ActivityQuery>()
  const parts = Object.entries(activityParts(t)).map(([value, label]) => ({ value: value as ActivityPart, label }))
  const days = [
    by.date({ name: 'happened_from', label: t('auth:dayPickerFrom') }),
    by.date({ name: 'happened_until', label: t('auth:dayPickerUntil') }),
  ]
  const specs = [
    by.many({
      name: 'part',
      label: t('auth:filterType'),
      anyLabel: t('auth:filterTypeAny'),
      words: { these: t('auth:filterTypeThese') },
      options: parts,
    }),
    ...days,
  ]
  const api = await serverApi()
  // Past the last page DRF answers 404, which reads here as nothing to show rather than a crash.
  const [{ data }, { data: counts }] = await Promise.all([
    api.userHistory(userId, pagedQueryFrom(specs, asked)),
    api.userHistoryCounts(userId, queryFrom(days, asked)),
  ])
  const events = data?.results ?? []

  return (
    <div className="flex flex-col gap-6">
      <ActivityHeader
        userId={userId}
        filters={[
          { label: t('auth:quickFilterAll'), count: counts?.total, holds: {} },
          ...parts
            .filter(({ value }) => counts && value in counts.counts)
            .map(({ value, label }) => ({ label, count: counts?.counts[value], holds: { part: value } })),
        ]}
      />
      {events.length === 0 ? (
        <EmptyState>
          {t(narrowed(specs, asked) ? 'auth:profileHistoryNoMatches' : 'auth:profileHistoryEmpty')}
        </EmptyState>
      ) : (
        <ActivityTimeline events={events} />
      )}
      {/* Awaited rather than nested as an element: an async element only renders under a server renderer. */}
      {await ResourcePaginator({ specs, asked, totalPages: data?.total_pages ?? 0 })}
    </div>
  )
}
