import { InboxHeader } from '@/components/app-auth/InboxHeader'
import { NotificationsList } from '@/components/app-auth/NotificationsList'
import { EmptyState } from '@/components/app/EmptyState'
import { type Asked, filtersFor, narrowed, pagedQueryFrom, queryFrom } from '@/components/app/Filters/filterSpec'
import { ResourcePaginator } from '@/components/app/ResourcePaginator'

import { sUseTranslation } from '@/i18n'
import { type InboxQuery, type Topic, inboxTopics } from '@/lib/inboxTopics'
import { serverApi } from '@/lib/serverApi'

/** This person's notifications, newest first, narrowed and paged by the address bar. */
export async function Inbox({ asked }: { asked: Asked }) {
  const { t } = await sUseTranslation(['auth'])
  const api = await serverApi()
  const labels = inboxTopics(t)
  const topics = Object.entries(labels).map(([value, label]) => ({ value: value as Topic, label }))
  const by = filtersFor<InboxQuery>()
  const all = t('auth:quickFilterAll')
  const days = [
    by.date({ name: 'happened_from', label: t('auth:dayPickerFrom') }),
    by.date({ name: 'happened_until', label: t('auth:dayPickerUntil') }),
  ]
  const specs = [
    // The API narrows to the unread only, so there is no asking for the read ones.
    by.one({
      name: 'unread',
      label: t('auth:profileNotificationsFilter'),
      anyLabel: all,
      options: [{ value: 'true', label: t('auth:profileNotificationsFilterUnread') }],
    }),
    by.many({
      name: 'topic',
      label: t('auth:profileNotificationsFilter'),
      anyLabel: all,
      words: { these: t('auth:filterTypeThese') },
      options: topics,
    }),
    ...days,
  ]
  const query = pagedQueryFrom(specs, asked)
  // One row is enough to count the unread: the page's `count` is the number.
  const [page, unread, counted] = await Promise.all([
    api.notifications(query),
    api.notifications({ unread: true, page_size: 1 }),
    api.notificationCounts(queryFrom(days, asked)),
  ])
  const items = page.data?.results ?? []
  const counts = counted.data

  return (
    <div className="flex flex-col gap-6">
      <InboxHeader
        unread={unread.data?.count ?? 0}
        counts={counts}
        topics={topics
          .filter(({ value }) => counts && value in counts.counts)
          .map(({ value, label }) => ({ label, count: counts?.counts[value], holds: { topic: value } }))}
      />
      {items.length === 0 ? (
        <EmptyState>
          {t(narrowed(specs, asked) ? 'auth:profileNotificationsNoMatches' : 'auth:profileNotificationsEmpty')}
        </EmptyState>
      ) : (
        // The list keeps what was marked read, so another page or filter is another list.
        <NotificationsList key={JSON.stringify(query)} initialItems={items} />
      )}
      {/* Awaited rather than nested as an element: an async element only renders under a server renderer. */}
      {await ResourcePaginator({ specs, asked, totalPages: page.data?.total_pages ?? 0 })}
    </div>
  )
}
