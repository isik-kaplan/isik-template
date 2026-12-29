import { ActivityTimeline } from '@/components/app-auth/ActivityTimeline'
import { EmptyState } from '@/components/app/EmptyState'
import { ResourceFilters } from '@/components/app/Filters/ResourceFilters'
import { type Asked, filtersFor, narrowed, pagedQueryFrom } from '@/components/app/Filters/filterSpec'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'

import { sUseTranslation } from '@/i18n'
import { type ActivityPart, type ActivityQuery, activityParts } from '@/lib/activity'
import { serverApi } from '@/lib/serverApi'

/** What happened to this account and what hangs off it, newest first, narrowed and paged by the address bar. */
export async function ActivityLog({ userId, asked }: { userId: string; asked: Asked }) {
  const { t } = await sUseTranslation(['auth'])
  const by = filtersFor<ActivityQuery>()
  const specs = [
    by.many({
      name: 'part',
      label: t('auth:filterType'),
      anyLabel: t('auth:filterTypeAny'),
      words: { these: t('auth:filterTypeThese') },
      options: Object.entries(activityParts(t)).map(([value, label]) => ({ value: value as ActivityPart, label })),
    }),
    by.date({ name: 'happened_from', label: t('auth:activityFrom') }),
    by.date({ name: 'happened_until', label: t('auth:activityUntil') }),
  ]
  const api = await serverApi()
  // Past the last page DRF answers 404, which reads here as nothing to show rather than a crash.
  const { data } = await api.userHistory(userId, pagedQueryFrom(specs, asked))
  const events = data?.results ?? []

  return (
    <div className="flex flex-col gap-6">
      <ResourceFilters specs={specs} />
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
